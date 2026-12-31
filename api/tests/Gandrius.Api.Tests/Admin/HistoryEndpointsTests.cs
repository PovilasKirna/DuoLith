using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Gandrius.Api.Tests.Course;
using Gandrius.Application.Admin;
using Gandrius.Tests.Support;

namespace Gandrius.Api.Tests.Admin;

public sealed class HistoryEndpointsTests : IClassFixture<ReleasedCourse>, IDisposable
{
    private readonly ReleasedCourse _released;
    private readonly Panel? _panel;

    // The tests share a database, so each looks for a name of its own.
    private readonly string _name = $"Ona{Guid.NewGuid():N}";

    public HistoryEndpointsTests(ReleasedCourse released)
    {
        _released = released;
        _panel = TestDatabase.IsAvailable ? new Panel(released) : null;
    }

    public void Dispose() => _panel?.Dispose();

    [PostgresFact]
    public async Task ChecksOfOneTopicAndDayAreOneRow()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin, _name);
        var today = DateTimeOffset.UtcNow;
        await SaveAsync(ona, ("w-kate", today), ("w-kate", today), ("w-suo", today), ("w-kate", today.AddDays(-3)));

        var rows = await ReadAsync(ona, $"part=course&words={_name}");

        Assert.Equal(["lines-checked 2", "lines-checked 1"], rows.Select(row => $"{Text(row, "kind")} {row.GetProperty("lines")}"));
        Assert.All(rows, row => Assert.Equal(_name, Text(row, "by")));
        Assert.All(rows, row => Assert.False(string.IsNullOrEmpty(Text(row, "about"))));
    }

    [PostgresFact]
    public async Task ADayBeginsWhereWhoeverLooksIs()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin, _name);
        var evening = new DateTimeOffset(2026, 12, 20, 21, 30, 0, TimeSpan.Zero);
        await SaveAsync(ona, ("w-kate", evening), ("w-suo", evening.AddHours(1)));

        Assert.Single(await ReadAsync(ona, $"part=course&words={_name}"));
        Assert.Equal(2, (await ReadAsync(ona, $"part=course&words={_name}&zone=Europe/Vilnius")).Count);
        Assert.Equal(HttpStatusCode.BadRequest, (await ona.Browser.GetAsync("/api/admin/history?zone=Nowhere")).StatusCode);
    }

    [PostgresFact]
    public async Task TwoTopicsWithTheSameNameStayApart()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin, _name);
        var course = await ona.Browser.GetFromJsonAsync<JsonElement>("/api/admin/lines");
        var lines = course.GetProperty("topics").EnumerateArray().GroupBy(topic => Text(topic, "name")).First(same => same.Count() > 1)
            .Select(topic => course.GetProperty("lines").EnumerateArray().First(line => Text(line, "topicId") == Text(topic, "id")))
            .Select(line => (Text(line, "id")!, DateTimeOffset.UtcNow)).ToArray();

        await SaveAsync(ona, lines);

        Assert.Equal(lines.Length, (await ReadAsync(ona, $"part=course&words={_name}")).Count);
    }

    [PostgresFact]
    public async Task AChosenRecordingIsFoundByItsTopic()
    {
        await _released.Api.RunAsync("import-recordings", RealCourse.Root);
        var ona = await _panel!.NewMemberAsync(Role.Admin, _name);
        await _released.Database.ExecuteAsync(
            $"INSERT INTO admin.changes (at, by, kind, subject) VALUES (now(), '{ona.Learner}', 'RecordingChosen', 'katė')");

        Assert.Equal("katė", Text(Assert.Single(await ReadAsync(ona, $"words={_name} letters")), "about"));
    }

    [PostgresFact]
    public async Task AnyWordOfALineFindsItWithoutAccentsOrCapitals()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin, _name);
        await SaveAsync(ona, ("w-kate", DateTimeOffset.UtcNow), ("w-suo", DateTimeOffset.UtcNow));

        Assert.Equal(1, Assert.Single(await ReadAsync(ona, $"words={_name} KATE")).GetProperty("lines").GetInt32());
        Assert.Equal(1, Assert.Single(await ReadAsync(ona, $"words=dog {_name}")).GetProperty("lines").GetInt32());
        Assert.Empty(await ReadAsync(ona, $"words={_name} zzz"));
    }

    [PostgresFact]
    public async Task ARoleSaysWhoGaveItToWhom()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin, _name);
        var lina = await _panel.NewPersonAsync("lina@example.com");
        await ona.Browser.PutAsJsonAsync($"/api/admin/people/{lina.Learner}", new { name = $"Lina{_name}", role = "editor" });

        var rows = await ReadAsync(ona, $"part=people&words={_name}");

        Assert.Equal(
            [("role-given", _name, $"Lina{_name}", "editor", false), ("role-given", null, _name, "admin", true)],
            rows.Select(row => (Text(row, "kind"), Text(row, "by"), Text(row, "about"), Text(row, "roleAfter"),
                row.GetProperty("isByServer").GetBoolean())));
    }

    [PostgresFact]
    public async Task ItAlsoHasTheReleases()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin, _name);

        var last = (await ReadAsync(ona, "part=releases"))[^1];

        Assert.Equal(("release-made-live", 1), (Text(last, "kind"), last.GetProperty("release").GetInt32()));
    }

    [PostgresFact]
    public async Task APageEndsWithAWholeDayAndTheNextGoesOnFromThere()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin, _name);
        var today = DateTimeOffset.UtcNow;
        foreach (var days in Enumerable.Range(0, 60).Chunk(50))
        {
            await SaveAsync(ona, [.. days.Select(day => ("w-kate", today.AddDays(-day)))]);
        }

        var first = await ReadPageAsync(ona, $"words={_name}&part=course");
        var before = Uri.EscapeDataString(first.GetProperty("before").GetString()!);
        var second = await ReadPageAsync(ona, $"words={_name}&part=course&before={before}");

        Assert.Equal((50, 10), (first.GetProperty("entries").GetArrayLength(), second.GetProperty("entries").GetArrayLength()));
        Assert.Equal(JsonValueKind.Null, second.GetProperty("before").ValueKind);
    }

    [PostgresFact]
    public async Task SomeoneWhoLeftHasNoNameThere()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin, _name);
        var jonas = await _panel.NewMemberAsync(Role.Editor, "Jonas");
        await SaveAsync(jonas, ("w-kate", DateTimeOffset.UtcNow));
        await _released.Database.ExecuteAsync($"DELETE FROM admin.members WHERE learner_id = '{jonas.Learner}'");

        var rows = await ReadAsync(ona, "part=course");

        Assert.Contains(rows, row => Text(row, "by") is null && !row.GetProperty("isByServer").GetBoolean());
        Assert.DoesNotContain(rows, row => Text(row, "by") == "Jonas");
    }

    [PostgresFact]
    public async Task OnlyAnAdminSeesItAndOnlyPartsThatExist()
    {
        var editor = await _panel!.NewMemberAsync(Role.Editor, _name);
        using var answer = await editor.Browser.GetAsync("/api/admin/history");
        Assert.Equal(HttpStatusCode.Forbidden, answer.StatusCode);

        var admin = await _panel.NewMemberAsync(Role.Admin, _name);
        using var wrong = await admin.Browser.GetAsync("/api/admin/history?part=7");
        Assert.Equal(HttpStatusCode.BadRequest, wrong.StatusCode);
    }

    private static string? Text(JsonElement row, string name) => row.GetProperty(name).GetString();

    private static async Task SaveAsync(Panel.Person person, params (string Line, DateTimeOffset At)[] checks)
    {
        var hash = $"{Guid.NewGuid():N}{Guid.NewGuid():N}";
        using var answer = await person.Browser.PostAsJsonAsync("/api/admin/checks", new
        {
            by = person.Learner,
            checks = checks.Select(check => new
            {
                id = Guid.NewGuid(),
                lineId = check.Line,
                subject = "text",
                hash,
                isRight = true,
                at = check.At,
            }),
            takenBack = Array.Empty<Guid>(),
        });
        Assert.Equal(HttpStatusCode.NoContent, answer.StatusCode);
    }

    private static Task<JsonElement> ReadPageAsync(Panel.Person person, string query) =>
        person.Browser.GetFromJsonAsync<JsonElement>($"/api/admin/history?{query}");

    private static async Task<List<JsonElement>> ReadAsync(Panel.Person person, string query) =>
        [.. (await ReadPageAsync(person, query)).GetProperty("entries").EnumerateArray()];
}
