using System.Net.Http.Json;
using System.Text.Json;
using Gandrius.Api.Tests.Admin;
using Gandrius.Api.Tests.Course;
using Gandrius.Application.Admin;
using Gandrius.Tests.Support;
using ModelContextProtocol.Client;

namespace Gandrius.Api.Tests.Claude;

/// <summary>Each test has words of its own, because they share a database.</summary>
public sealed class SoundToolsTests(ReleasedCourse released) : IClassFixture<ReleasedCourse>, IAsyncLifetime
{
    private const string Name = "Zigmantė";

    private readonly Panel? _panel = TestDatabase.IsAvailable ? new Panel(released) : null;
    private Panel.Person _zigmante = null!;
    private McpClient _claude = null!;

    public async Task InitializeAsync()
    {
        if (_panel is not null)
        {
            _zigmante = await _panel.NewMemberAsync(Role.Admin, Name);
            _claude = await ClaudeClient.ConnectAsync(_panel.NewBrowser(), (await Panel.MakeKeyAsync(_zigmante)).Secret);
        }
    }

    public async Task DisposeAsync()
    {
        if (_panel is not null)
        {
            await _claude.DisposeAsync();
            _panel.Dispose();
        }
    }

    [PostgresFact]
    public async Task ASoundThatIsWrongComesWithItsNoteAndWithoutAName()
    {
        var hash = await MakeAsync("lova");
        await ChooseAsync("lova", hash);
        await CheckAsync(hash, isRight: false, "the stress is on the last syllable");

        var sounds = await _claude.UseAsync("get_sounds", new { show = "wrong", topicId = "kambarys" });

        var text = Assert.Single(sounds.GetProperty("texts").EnumerateArray());
        Assert.Equal(("lova", "bed"), (Text(text, "lt"), Text(text, "en")));
        Assert.Contains(text.GetProperty("lines").EnumerateArray(), line => (Text(line, "id"), Text(line, "topicId")) == ("1w-lova", "kambarys"));
        var recording = Assert.Single(text.GetProperty("recordings").EnumerateArray());
        Assert.Equal(
            (hash, "rima", "alone", "wrong", "the stress is on the last syllable"),
            (Text(recording, "hash"), Text(recording, "voice"), Text(recording, "way"), Text(recording, "check"), Text(recording, "note")));
        Assert.True(recording.GetProperty("isPlayed").GetBoolean());
        Assert.InRange(recording.GetProperty("checkedAt").GetDateTimeOffset(), DateTimeOffset.UtcNow.AddMinutes(-5), DateTimeOffset.UtcNow);

        var topic = await _claude.UseAsync("get_topic", new { id = "kambarys" });
        var line = FindLine(topic, "1w-lova");
        Assert.Equal(
            (null, "wrong", "the stress is on the last syllable"), (Text(line, "check"), Text(line, "sound"), Text(line, "soundNote")));
        Assert.Null(Text(FindLine(topic, "1p-kambarys"), "sound"));

        foreach (var answer in (string[])[sounds.GetRawText(), topic.GetRawText()])
        {
            Assert.DoesNotContain(Name, answer, StringComparison.Ordinal);
            Assert.DoesNotContain($"{_zigmante.Learner}", answer, StringComparison.Ordinal);
        }
    }

    [PostgresFact]
    public async Task ARecordingSaysWhatWasTypedForIt()
    {
        var typed = await MakeAsync("Kur mano knyga?", reads: "Kur mano knyGA?");
        var fromElsewhere = await MakeAsync("Kur mano knyga?");
        await released.Database.ExecuteAsync($"DELETE FROM course.recording_orders WHERE hash = '{fromElsewhere}'");

        var sounds = await _claude.UseAsync("get_sounds", new { show = "not-checked", topicId = "kambarys" });
        var recordings = sounds.GetProperty("texts").EnumerateArray().Single(each => Text(each, "lt") == "Kur mano knyga?").GetProperty("recordings");
        Assert.Equal(
            [(fromElsewhere, null), (typed, "Kur mano knyGA?")],
            recordings.EnumerateArray().Select(one => (Text(one, "hash"), Text(one, "reads"))));
    }

    [PostgresFact]
    public async Task AWordThatFailedBeforeIsStillFoundOnceItSoundsRight()
    {
        var first = await MakeAsync("stalas");
        await ChooseAsync("stalas", first);
        await CheckAsync(first, isRight: false, "too fast");
        var second = await MakeAsync("stalas", voice: "zilvinas");

        // Learners still hear the first one. The other waits for a person.
        Assert.Equal([$"{second}", $"{first} played wrong"], await ListAsync("wrong", "stalas"));
        await CheckAsync(second, isRight: false, "too slow");
        var third = await MakeAsync("stalas");
        Assert.Equal([third, $"{second} wrong", $"{first} played wrong"], await ListAsync("wrong", "stalas"));
        Assert.Null(await ListAsync("right", "stalas"));

        await ChooseAsync("stalas", third);

        string[] all = [$"{third} played right", $"{second} wrong", $"{first} wrong"];
        Assert.Null(await ListAsync("wrong", "stalas"));
        Assert.Equal(all, await ListAsync("ever-wrong", "stalas"));
        Assert.Equal(all, await ListAsync("right", "stalas"));
    }

    [PostgresFact]
    public async Task ARecordingThatWasFoundRightSinceWasStillWrongOnce()
    {
        var hash = await MakeAsync("langas");
        await ChooseAsync("langas", hash);
        var check = await CheckAsync(hash, isRight: false, "the stress is on the first syllable");
        await CheckAsync(hash, isRight: true, note: null);

        Assert.Null(await ListAsync("wrong", "langas"));
        Assert.Equal([$"{hash} played right"], await ListAsync("ever-wrong", "langas"));
        var sounds = await _claude.UseAsync("get_sounds", new { show = "ever-wrong", topicId = "kambarys" });
        var recording = sounds.GetProperty("texts").EnumerateArray().Single(each => Text(each, "lt") == "langas").GetProperty("recordings")[0];
        Assert.Equal("the stress is on the first syllable", Text(Assert.Single(recording.GetProperty("earlierWrong").EnumerateArray()), "note"));

        await TakeBackAsync(check);
        Assert.Null(await ListAsync("ever-wrong", "langas"));
    }

    [PostgresFact]
    public async Task ATalkIsNotRightWhileOneOfItsLinesHasNoVoice()
    {
        const string Line = "Ar mėgsti duoną?";
        using var added = await _zigmante.Browser.PostAsJsonAsync("/api/admin/topics/maistas/lines", new
        {
            lines = new[] { new { lesson = 2, isPractice = true, line = TalkEndpointsTests.TalkOf("At the shop", Line) } },
        });
        added.EnsureSuccessStatusCode();
        await ChooseAsync(Line, await MakeAsync(Line), inTalksBy: "rima");
        await released.Database.ExecuteAsync(
            """UPDATE course.lines SET content = replace(content::text, '"who": "Jonas"', '"who": "Nobody"')::jsonb WHERE id = '1s-at-the-shop'""");

        var topic = await _claude.UseAsync("get_topic", new { id = "maistas" });
        var talk = topic.GetProperty("lessons")[1].GetProperty("practice").EnumerateArray().Single(line => Text(line, "id") == "1s-at-the-shop");
        Assert.Contains(talk.GetProperty("problems").EnumerateArray(), problem => problem.GetString()!.Contains("Nobody", StringComparison.Ordinal));
        Assert.Null(Text(talk, "sound"));
    }

    [PostgresFact]
    public async Task ANewOneThatSoundsWrongIsOnTheListAsInThePanel()
    {
        Assert.Equal([], await ListAsync("silent", "kėdė"));
        var hash = await MakeAsync("kėdė");
        Assert.Equal([hash], await ListAsync("silent", "kėdė"));
        Assert.Equal([hash], await ListAsync("not-checked", "kėdė"));
        Assert.Null(await ListAsync("wrong", "kėdė"));

        var check = await CheckAsync(hash, isRight: false, note: null);
        Assert.Equal([$"{hash} wrong"], await ListAsync("wrong", "kėdė"));
        Assert.Null(await ListAsync("not-checked", "kėdė"));

        await TakeBackAsync(check);
        Assert.Null(await ListAsync("ever-wrong", "kėdė"));
    }

    [PostgresFact]
    public async Task ALineOfATalkOnlyHasRecordingsInItsVoice()
    {
        const string Line = "Ar mėgsti pieną?";
        using var added = await _zigmante.Browser.PostAsJsonAsync("/api/admin/topics/maistas/lines", new
        {
            lines = new[] { new { lesson = 1, isPractice = true, line = TalkEndpointsTests.TalkOf("At the farm") } },
        });
        added.EnsureSuccessStatusCode();
        await MakeAsync(Line, voice: "zilvinas");
        var hers = await MakeAsync(Line);
        await ChooseAsync(Line, hers, inTalksBy: "rima");
        await CheckAsync(hers, isRight: false, "she sounds angry");

        var wrong = await _claude.UseAsync("get_sounds", new { show = "wrong", topicId = "maistas" });
        var text = wrong.GetProperty("texts").EnumerateArray().Single(each => Text(each, "inTalksBy") is not null);
        Assert.Equal((Line, "rima"), (Text(text, "lt"), Text(text, "inTalksBy")));
        Assert.Equal(hers, Text(Assert.Single(text.GetProperty("recordings").EnumerateArray()), "hash"));

        // One wrong line makes the talk wrong.
        var talk = (await _claude.UseAsync("get_topic", new { id = "maistas" })).GetProperty("lessons")[0].GetProperty("practice")
            .EnumerateArray().Single(line => Text(line, "id") == "1s-at-the-farm");
        Assert.Equal(("wrong", "she sounds angry"), (Text(talk, "sound"), Text(talk, "soundNote")));
    }

    [PostgresFact]
    public async Task ALongAnswerComesInParts()
    {
        var all = await _claude.UseAsync("get_sounds", new { show = "silent" });
        Assert.Equal((200, 201), (all.GetProperty("texts").GetArrayLength(), all.GetProperty("next").GetInt32()));
        var count = all.GetProperty("count").GetInt32();

        var last = await _claude.UseAsync("get_sounds", new { show = "silent", from = count });
        Assert.Equal((count, 1), (last.GetProperty("count").GetInt32(), last.GetProperty("texts").GetArrayLength()));
        Assert.False(last.TryGetProperty("next", out _));

        var level = await _claude.UseAsync("get_sounds", new { show = "silent", level = 1 });
        Assert.InRange(level.GetProperty("count").GetInt32(), 1, count - 1);
        Assert.Contains("get_course has them", await _claude.FailAsync("get_sounds", new { show = "silent", topicId = "nowhere" }), StringComparison.Ordinal);
    }

    private async Task<string> MakeAsync(string text, string voice = "rima", string? reads = null)
    {
        reads ??= text;
        using var response = await _zigmante.Browser.PostAsJsonAsync(
            "/api/admin/recordings", new { id = Guid.NewGuid(), text, voice, way = "alone", reads, credits = reads.Length });
        response.EnsureSuccessStatusCode();
        return Text((await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("recording"), "hash")!;
    }

    private async Task ChooseAsync(string text, string hash, string? inTalksBy = null)
    {
        using var response = await _zigmante.Browser.PutAsJsonAsync("/api/admin/spoken", new { lineId = "w-any", text, hash, inTalksBy });
        response.EnsureSuccessStatusCode();
    }

    private async Task<Guid> CheckAsync(string hash, bool isRight, string? note)
    {
        var id = Guid.NewGuid();
        await SendAsync(new
        {
            by = _zigmante.Learner,
            checks = new[] { new { id, lineId = "w-any", subject = "sound", hash, isRight, note, at = DateTimeOffset.UtcNow } },
            takenBack = Array.Empty<Guid>(),
        });
        return id;
    }

    private Task TakeBackAsync(Guid check) =>
        SendAsync(new { by = _zigmante.Learner, checks = Array.Empty<object>(), takenBack = new[] { check } });

    private async Task SendAsync(object checks)
    {
        using var saved = await _zigmante.Browser.PostAsJsonAsync("/api/admin/checks", checks);
        saved.EnsureSuccessStatusCode();
    }

    /// <returns>The recordings of this word, as in "{hash} played wrong". Null when it isn't on the list.</returns>
    private async Task<IReadOnlyList<string>?> ListAsync(string show, string text)
    {
        var sounds = await _claude.UseAsync("get_sounds", new { show, topicId = "kambarys" });
        return sounds.GetProperty("texts").EnumerateArray().Where(each => Text(each, "lt") == text)
            .Select(each => each.GetProperty("recordings").EnumerateArray().Select(one => string.Join(
                ' ',
                ((string?[])[Text(one, "hash"), one.TryGetProperty("isPlayed", out _) ? "played" : null, Text(one, "check")]).OfType<string>())).ToList())
            .SingleOrDefault();
    }

    private static JsonElement FindLine(JsonElement topic, string id) =>
        topic.GetProperty("lessons").EnumerateArray()
            .SelectMany(lesson => lesson.GetProperty("lines").EnumerateArray())
            .Single(line => Text(line, "id") == id);

    private static string? Text(JsonElement from, string name) =>
        from.TryGetProperty(name, out var value) ? value.GetString() : null;
}
