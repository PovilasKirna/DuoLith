using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Gandrius.Api.Tests.Course;
using Gandrius.Application.Admin;
using Gandrius.Tests.Support;
using Npgsql;

namespace Gandrius.Api.Tests.Admin;

public sealed class CheckEndpointsTests : IClassFixture<ReleasedCourse>, IDisposable
{
    private readonly ReleasedCourse _released;
    private readonly Panel? _panel;

    // Each test has hashes of its own, because they share a database.
    private readonly string _hash = $"{Guid.NewGuid():N}{Guid.NewGuid():N}";
    private readonly string _otherHash = $"{Guid.NewGuid():N}{Guid.NewGuid():N}";

    public CheckEndpointsTests(ReleasedCourse released)
    {
        _released = released;
        _panel = TestDatabase.IsAvailable ? new Panel(released) : null;
    }

    public void Dispose() => _panel?.Dispose();

    [PostgresFact]
    public async Task EveryLineComesOnceInTheOrderOfThePathWithItsRecording()
    {
        await _released.Api.RunAsync("import-recordings", RealCourse.Root);
        var editor = await _panel!.NewMemberAsync(Role.Editor);

        var answer = await editor.Browser.GetFromJsonAsync<JsonElement>("/api/admin/lines");

        var topics = answer.GetProperty("topics").EnumerateArray().Select(topic => topic.GetProperty("id").GetString()).ToList();
        var all = answer.GetProperty("lines").EnumerateArray().ToList();
        Assert.Equal(85, topics.Count);
        Assert.Equal(all.Count, all.Select(line => line.GetProperty("id").GetString()).Distinct().Count());

        // Learners don't have the ones that aren't ready, and those have no recording yet.
        var lines = all.Where(line => !line.GetProperty("isHeld").GetBoolean()).ToList();

        // Also what's only offered as a wrong answer. A line without a topic would be missing here.
        var course = await editor.Browser.GetFromJsonAsync<JsonElement>("/api/course/1/items");
        Assert.Equal(course.GetProperty("items").GetArrayLength(), lines.Count);
        Assert.Equal(topics, lines.Select(line => line.GetProperty("topicId").GetString()).Distinct());
        Assert.All(lines, line => Assert.Equal(JsonValueKind.Object, line.GetProperty("recording").ValueKind));

        var drill = lines.Single(line => line.GetProperty("id").GetString() == "1d-ant-stalo");
        Assert.Equal(
            ("drill", "Knyga yra ant stalo.", "The book is on the table.", 64),
            (drill.GetProperty("kind").GetString(), drill.GetProperty("lt").GetString(),
                drill.GetProperty("en").GetString(), drill.GetProperty("textHash").GetString()!.Length));
        Assert.Equal("knyga yra ant stalo", drill.GetProperty("recording").GetProperty("text").GetString());
    }

    [PostgresFact]
    public async Task TheNewestOfEachPersonIsKeptAndComesFirst()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin, "Ona");
        var jonas = await _panel.NewMemberAsync(Role.Editor, "Jonas");

        await SaveAsync(ona, Sound("w-kate", isRight: true), Sound("w-kate", isRight: false, "  Too fast. "));
        await SaveAsync(jonas, Sound("w-kate", isRight: true));

        Assert.Equal(["Jonas: right, not mine", "Ona: wrong, Too fast., mine"], await ReadAsync(ona));
        Assert.Equal(["Jonas: right, mine", "Ona: wrong, Too fast., not mine"], await ReadAsync(jonas));
    }

    [PostgresFact]
    public async Task OneThatWaitedForAConnectionDoesNotCountOverALaterOne()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin);
        var now = DateTimeOffset.UtcNow;

        await SaveAsync(ona, Sound("w-kate", isRight: true) with { At = now.AddMinutes(-5) });
        await SaveAsync(ona, Sound("w-kate", isRight: false) with { At = now.AddHours(-1) });
        Assert.Equal(["Ona: right, mine"], await ReadAsync(ona));

        // A clock that's a day fast doesn't keep it on top for a day.
        await SaveAsync(ona, Sound("w-kate", isRight: false) with { At = now.AddDays(1) });
        await SaveAsync(ona, Sound("w-kate", isRight: true));
        Assert.Equal(["Ona: right, mine"], await ReadAsync(ona));
    }

    [PostgresFact]
    public async Task ASoundIsSharedByLinesAndATextIsNot()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin);

        await SaveAsync(ona, Sound("w-kate", isRight: false), Sound("d-kate", isRight: true));
        Assert.Equal(["Ona: right, mine"], await ReadAsync(ona));

        await SaveAsync(ona, Text("w-kate", isRight: false), Text("d-kate", isRight: true));
        Assert.Equal(["Ona: right, mine", "Ona: wrong, mine"], await ReadAsync(ona, _otherHash));
    }

    [PostgresFact]
    public async Task SendingTheSameAgainChangesNothing()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin);
        var (first, second) = (Sound("w-kate", isRight: true), Sound("w-kate", isRight: false));
        await SaveAsync(ona, first, second);

        await Task.WhenAll(Enumerable.Range(0, 5).Select(_ => SaveAsync(ona, first)));

        Assert.Equal(["Ona: wrong, mine"], await ReadAsync(ona));
        Assert.Equal(2, await _released.Database.QueryAsync<long>(
            $"SELECT count(*) FROM course.checks WHERE hash = '{_hash}'"));
    }

    [PostgresFact]
    public async Task TakingACheckBackBringsBackTheOneBeforeButNotForSomeoneElse()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin, "Ona");
        var jonas = await _panel.NewMemberAsync(Role.Editor, "Jonas");
        var (first, second) = (Sound("w-kate", isRight: true), Sound("w-kate", isRight: false));
        await SaveAsync(ona, first, second);

        await TakeBackAsync(jonas, second.Id);
        Assert.Equal(["Ona: wrong, mine"], await ReadAsync(ona));

        await TakeBackAsync(ona, second.Id, second.Id);
        await TakeBackAsync(ona, second.Id);
        Assert.Equal(["Ona: right, mine"], await ReadAsync(ona));

        await TakeBackAsync(ona, first.Id);
        Assert.Empty(await ReadAsync(ona));
    }

    [PostgresFact]
    public async Task ACheckStaysWhenItsAccountIsErased()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin, "Ona");
        var jonas = await _panel.NewMemberAsync(Role.Editor, "Jonas");
        await SaveAsync(jonas, Sound("w-kate", isRight: false));

        Assert.Equal(0, (await _released.Api.RunAsync("erase", $"{jonas.Learner}")).ExitCode);

        Assert.Equal(["nobody: wrong, not mine"], await ReadAsync(ona));
        var refused = await Assert.ThrowsAsync<PostgresException>(
            () => _released.Database.ExecuteAsync("DELETE FROM course.checks"));
        Assert.Equal(PostgresErrorCodes.IntegrityConstraintViolation, refused.SqlState);
    }

    [PostgresFact]
    public async Task TheChecksOfSomeoneElseAreNotSaved()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin);
        var jonas = await _panel.NewMemberAsync(Role.Editor);

        using var response = await jonas.Browser.PostAsJsonAsync("/api/admin/checks", new
        {
            by = ona.Learner,
            checks = new[] { Sound("w-kate", isRight: true) },
            takenBack = Array.Empty<Guid>(),
        });

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Empty(await ReadAsync(ona));
    }

    [PostgresFact]
    public async Task WhatCannotBeACheckIsRefused()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin);
        var good = Sound("w-kate", isRight: true);

        foreach (var checks in (CheckToSend?[][])
            [
                [null],
                [good with { Id = Guid.Empty }],
                [good with { Subject = 7 }],
                [good with { Hash = "abc" }],
                [good with { Hash = $"{_hash}\n" }],
                [good with { LineId = "" }],
                [good with { LineId = "Not an id" }],
                [good with { Note = "a\0" }],
                [good, good with { Id = Guid.NewGuid(), Note = new string('a', 201) }],
                [.. Enumerable.Range(0, 51).Select(_ => good with { Id = Guid.NewGuid() })],
            ])
        {
            using var response = await SendAsync(ona, checks, []);
            Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        }

        Assert.Empty(await ReadAsync(ona));
    }

    private CheckToSend Sound(string lineId, bool isRight, string? note = null) =>
        new(Guid.NewGuid(), lineId, "sound", _hash, isRight, DateTimeOffset.UtcNow, note);

    private CheckToSend Text(string lineId, bool isRight) =>
        new(Guid.NewGuid(), lineId, "text", _otherHash, isRight, DateTimeOffset.UtcNow, Note: null);

    private static Task<HttpResponseMessage> SendAsync(Panel.Person person, CheckToSend?[] checks, Guid[] takenBack) =>
        person.Browser.PostAsJsonAsync("/api/admin/checks", new { by = person.Learner, checks, takenBack });

    private static async Task SaveAsync(Panel.Person person, params CheckToSend[] checks)
    {
        using var response = await SendAsync(person, checks, []);
        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
    }

    private static async Task TakeBackAsync(Panel.Person person, params Guid[] ids)
    {
        using var response = await SendAsync(person, [], ids);
        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
    }

    private async Task<IEnumerable<string>> ReadAsync(Panel.Person person, string? hash = null) =>
        (await person.Browser.GetFromJsonAsync<List<JsonElement>>("/api/admin/checks"))!
            .Where(check => check.GetProperty("hash").GetString() == (hash ?? _hash))
            .Select(check => string.Join(", ", ((string?[])
                [
                    $"{check.GetProperty("by").GetString() ?? "nobody"}: {(check.GetProperty("isRight").GetBoolean() ? "right" : "wrong")}",
                    check.GetProperty("note").GetString(),
                    check.GetProperty("isMine").GetBoolean() ? "mine" : "not mine",
                ]).Where(part => part is not null)));

    private sealed record CheckToSend(
        Guid Id, string LineId, object Subject, string Hash, bool IsRight, DateTimeOffset At, string? Note);
}
