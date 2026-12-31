using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Gandrius.Application.Admin;
using Gandrius.Tests.Support;
using ReleasedCourse = Gandrius.Api.Tests.Course.ReleasedCourse;

namespace Gandrius.Api.Tests.Admin;

public sealed class ReleaseEndpointsTests(ReleasedCourse released) : IClassFixture<ReleasedCourse>, IDisposable
{
    private readonly Panel? _panel = TestDatabase.IsAvailable ? new Panel(released) : null;

    public void Dispose() => _panel?.Dispose();

    [PostgresFact]
    public async Task WhatWasSeenGoesOutAndCanBeTakenBack()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin, "Ona");
        var before = await ChangesAsync(ona);
        Assert.True(before.GetProperty("isSame").GetBoolean());
        // The real course can have lines that aren't ready.
        var waiting = before.GetProperty("lines").EnumerateArray().Select(each => Text(each.GetProperty("line"), "id")).ToHashSet();
        await SaveAsync(ona, "w-suo", new { kind = "word", lt = "šuo", en = "a dog" });
        await SaveAsync(ona, "w-kate", new { kind = "word", lt = "katė", en = "a cat" }, isHeld: true);

        var changes = await ChangesAsync(ona);

        var live = changes.GetProperty("live").GetProperty("number").GetInt32();
        var lines = changes.GetProperty("lines").EnumerateArray()
            .Where(each => !waiting.Contains(Text(each.GetProperty("line"), "id"))).ToList();
        Assert.Equal(
            [("w-suo", false, "Ona"), ("w-kate", true, "Ona")],
            lines.Select(each => (
                Text(each.GetProperty("line"), "id"), each.GetProperty("line").GetProperty("isHeld").GetBoolean(), Text(each, "by")))
                .OrderByDescending(each => each.Item1));
        var field = lines.Single(each => Text(each.GetProperty("line"), "id") == "w-suo").GetProperty("changes")[0];
        Assert.Equal(("english", "dog", "a dog"), (Text(field, "field"), Text(field, "before"), Text(field, "after")));

        using var made = await ReleaseAsync(ona, Text(changes, "seen"), " Better English ");
        Assert.Equal(live + 1, (await made.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("number").GetInt32());
        Assert.Contains("a dog", await EnglishOfAsync("w-suo"), StringComparison.Ordinal);
        Assert.DoesNotContain("a cat", await EnglishOfAsync("w-kate"), StringComparison.Ordinal);

        var newest = (await ona.Browser.GetFromJsonAsync<JsonElement>("/api/admin/releases"))[0];
        Assert.Equal(("Ona", "Better English", 1), (Text(newest, "by"), Text(newest, "note"), newest.GetProperty("changedLines").GetInt32()));

        using var back = await ona.Browser.PostAsync($"/api/admin/releases/{live}/live", content: null);
        Assert.Equal(HttpStatusCode.OK, back.StatusCode);
        Assert.DoesNotContain("a dog", await EnglishOfAsync("w-suo"), StringComparison.Ordinal);
        var history = await ona.Browser.GetFromJsonAsync<JsonElement>("/api/admin/history?part=releases");
        Assert.Equal(
            [("went-back-to-release", "Ona", null), ("release-made-live", "Ona", "Better English"), ("release-made-live", null, null)],
            history.GetProperty("entries").EnumerateArray().Select(each => (Text(each, "kind"), Text(each, "by"), Text(each, "note"))));

        Assert.Equal(2, await CountAsync("ona"));
        Assert.Equal(1, await CountAsync("better ona"));
        Assert.Equal(0, await CountAsync("jonas"));

        // The tests share one course.
        await SaveAsync(ona, "w-suo", new { kind = "word", lt = "šuo", en = "dog" });
        await SaveAsync(ona, "w-kate", new { kind = "word", lt = "katė", en = "cat" });
        Assert.True((await ChangesAsync(ona)).GetProperty("isSame").GetBoolean());

        async Task<int> CountAsync(string words) =>
            (await ona.Browser.GetFromJsonAsync<JsonElement>($"/api/admin/history?part=releases&words={words}"))
                .GetProperty("entries").GetArrayLength();

        async Task<string> EnglishOfAsync(string id)
        {
            var line = await ona.Browser.GetFromJsonAsync<JsonElement>($"/api/admin/lines/{id}");
            return Text(line.GetProperty("live"), "en")!;
        }
    }

    [PostgresFact]
    public async Task AProblemStopsTheReleaseUntilItsLineWaits()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin);
        var line = new { kind = "word", lt = "brzukas", en = "hedgehog" };
        await SaveAsync(ona, "w-ezys", line);

        var changes = await ChangesAsync(ona);

        Assert.Null(Text(changes, "seen"));
        var problem = Assert.Single(changes.GetProperty("problems").EnumerateArray());
        Assert.Equal("w-ezys", Text(problem, "id"));
        using var refused = await ReleaseAsync(ona, "anything", note: null);
        Assert.Equal(HttpStatusCode.Conflict, refused.StatusCode);
        Assert.False((await refused.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("isEditingOff").GetBoolean());

        await SaveAsync(ona, "w-ezys", line, isHeld: true);
        Assert.NotNull(Text(await ChangesAsync(ona), "seen"));

        // The tests share one course.
        await SaveAsync(ona, "w-ezys", new { kind = "word", lt = "ežys", en = "hedgehog" });
        Assert.True((await ChangesAsync(ona)).GetProperty("isSame").GetBoolean());
    }

    [PostgresFact]
    public async Task OnlyAnAdminReleases()
    {
        var jonas = await _panel!.NewMemberAsync(Role.Editor, "Jonas", "jonas@example.com");

        using var release = await ReleaseAsync(jonas, Text(await ChangesAsync(jonas), "seen") ?? "x", note: null);
        using var back = await jonas.Browser.PostAsync("/api/admin/releases/1/live", content: null);

        Assert.Equal((HttpStatusCode.Forbidden, HttpStatusCode.Forbidden), (release.StatusCode, back.StatusCode));
    }

    [PostgresFact]
    public async Task AVersionThatDoesNotExistIsNotFoundAndALongNoteIsRefused()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin);

        using var back = await ona.Browser.PostAsync("/api/admin/releases/99/live", content: null);
        using var tooLong = await ReleaseAsync(ona, "x", new string('a', 201));
        using var withZero = await ReleaseAsync(ona, "x", "a\0b");

        Assert.Equal(HttpStatusCode.NotFound, back.StatusCode);
        Assert.Equal((HttpStatusCode.BadRequest, HttpStatusCode.BadRequest), (tooLong.StatusCode, withZero.StatusCode));
    }

    private static Task<JsonElement> ChangesAsync(Panel.Person person) =>
        person.Browser.GetFromJsonAsync<JsonElement>("/api/admin/changes");

    private static Task<HttpResponseMessage> ReleaseAsync(Panel.Person person, string? seen, string? note) =>
        person.Browser.PostAsJsonAsync("/api/admin/releases", new { seen, note });

    private static async Task SaveAsync(Panel.Person person, string id, object line, bool isHeld = false)
    {
        var now = await person.Browser.GetFromJsonAsync<JsonElement>($"/api/admin/lines/{id}");
        using var saved = await person.Browser.PutAsJsonAsync(
            $"/api/admin/lines/{id}", new { version = now.GetProperty("version").GetUInt32(), line, isHeld });
        Assert.Equal(HttpStatusCode.OK, saved.StatusCode);
    }

    private static string? Text(JsonElement from, string name) => from.GetProperty(name).GetString();
}
