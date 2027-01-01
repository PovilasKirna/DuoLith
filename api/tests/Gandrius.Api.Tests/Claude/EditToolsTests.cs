using System.Net.Http.Json;
using System.Text.Json;
using Gandrius.Api.Admin;
using Gandrius.Api.Tests.Admin;
using Gandrius.Api.Tests.Course;
using Gandrius.Application.Admin;
using Gandrius.Application.Course;
using Gandrius.Tests.Support;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting.Internal;
using ModelContextProtocol.Client;

namespace Gandrius.Api.Tests.Claude;

public sealed class EditToolsTests(ReleasedCourse released) : IClassFixture<ReleasedCourse>, IAsyncLifetime
{
    private readonly Panel? _panel = TestDatabase.IsAvailable ? new Panel(released) : null;
    private Panel.Person _ona = null!;
    private McpClient _claude = null!;

    public async Task InitializeAsync()
    {
        if (_panel is not null)
        {
            _ona = await _panel.NewMemberAsync(Role.Admin);
            _claude = await ClaudeClient.ConnectAsync(_panel.NewBrowser(), (await Panel.MakeKeyAsync(_ona)).Secret);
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
    public async Task ANewTopicReachesLearnersOnlyAfterAPersonHasCheckedAndReleasedIt()
    {
        var id = await AddTopicAsync("Mano skaičiai");
        var added = await AddAsync(id, Word("vienas", "one"), Word("du", "two"));
        Assert.Equal(2, added.GetProperty("added").GetInt32());
        var lines = await LinesAsync(id);
        Assert.All(lines, line => Assert.False(line.GetProperty("isReady").GetBoolean()));

        var marked = await MarkReadyAsync(id, lines);
        Assert.Equal((0, 2), (marked.GetProperty("ready").GetInt32(), marked.GetProperty("stillWaiting").GetArrayLength()));

        await CheckAsync(Text(lines[0], "id")!);
        marked = await MarkReadyAsync(id, lines);
        Assert.Equal(1, marked.GetProperty("ready").GetInt32());
        Assert.Equal(Text(lines[1], "id"), Assert.Single(marked.GetProperty("stillWaiting").EnumerateArray()).GetString());

        await CheckAsync(Text(lines[1], "id")!);
        Assert.Equal(2, (await MarkReadyAsync(id, lines)).GetProperty("ready").GetInt32());
        Assert.Equal(2, (await MarkReadyAsync(id, lines)).GetProperty("ready").GetInt32());
        Assert.DoesNotContain(id, await CourseAsync(), StringComparison.Ordinal);

        var changes = await ReadAsync("changes");
        using var release = await _ona.Browser.PostAsJsonAsync("/api/admin/releases", new { seen = Text(changes, "seen"), note = "Numbers" });
        release.EnsureSuccessStatusCode();
        Assert.Contains(id, await CourseAsync(), StringComparison.Ordinal);

        var line = (await LinesAsync(id))[0];
        var refused = await _claude.FailAsync("take_out_line", new { id = Text(line, "id"), version = Version(line) });
        Assert.Contains("Learners have this line", refused, StringComparison.Ordinal);
        refused = await _claude.FailAsync(
            "change_topic", new { id, seen = TopicOf("Mano skaičiai"), topic = TopicOf("Skaičiai ir aš") });
        Assert.Contains("Learners have this topic", refused, StringComparison.Ordinal);

        async Task<string> CourseAsync() => await _panel!.NewBrowser().GetStringAsync("/api/course");
    }

    [PostgresFact]
    public async Task TheSameTwiceAddsNothing()
    {
        var id = await AddTopicAsync("Mano daiktai");
        object[] lines =
        [
            Word("kuprinė", "backpack"),
            new
            {
                lesson = 1,
                isPractice = false,
                line = new
                {
                    kind = "drill",
                    lt = "Čia mano kuprin[ė].",
                    en = "Here is my backpack.",
                    options = new[] { new { text = "ė", name = "nominative" }, new { text = "ės", name = "genitive" } },
                    tip = "It's who or what the sentence is about.",
                },
            },
        ];
        Assert.Equal(2, (await AddAsync(id, lines)).GetProperty("added").GetInt32());

        Assert.Equal(id, await AddTopicAsync("Mano daiktai"));
        var again = await AddAsync(id, lines);

        Assert.Equal(0, again.GetProperty("added").GetInt32());
        Assert.Equal([1, 2], again.GetProperty("alreadyThere").EnumerateArray().Select(each => each.GetInt32()));
        Assert.Equal(2, (await LinesAsync(id)).Count);
    }

    [PostgresFact]
    public async Task TheSameListTwiceAtOnceIsAddedOnceAndEachAnswerIsTrue()
    {
        var id = await AddTopicAsync("Mano vaisiai");
        object[] lines = [Word("Brzukas", "Little stork"), Word("obuolys", "apple")];

        var answers = await Task.WhenAll(Enumerable.Range(0, 4).Select(_ => AddAsync(id, lines)));

        var first = Assert.Single(answers, answer => answer.GetProperty("added").GetInt32() == 2);
        Assert.NotEmpty(first.GetProperty("problems").EnumerateArray());
        Assert.All(answers.Where(answer => answer.GetProperty("added").GetInt32() == 0), answer =>
        {
            Assert.Equal([1, 2], answer.GetProperty("alreadyThere").EnumerateArray().Select(each => each.GetInt32()));
            Assert.Empty(answer.GetProperty("problems").EnumerateArray());
        });
        Assert.Equal(2, (await LinesAsync(id)).Count);
    }

    [PostgresFact]
    public async Task OneLineThatCannotBeReadStopsAllOfThem()
    {
        var id = await AddTopicAsync("Mano oras");

        var refused = await _claude.FailAsync(
            "add_lines", new { topicId = id, lines = new[] { Word("saulė", "sun"), Word("", "rain") } });
        Assert.Contains("line 2", refused, StringComparison.Ordinal);
        refused = await _claude.FailAsync(
            "add_lines", new { topicId = id, lines = new[] { Word("saulė", "sun"), Word("lietus", "rain", lesson: 2) } });
        Assert.Contains("Nothing was done", refused, StringComparison.Ordinal);

        Assert.Empty(await LinesAsync(id));
    }

    [PostgresFact]
    public async Task ALineWithAProblemIsSavedAndTheAnswerSaysWhatItIs()
    {
        var id = await AddTopicAsync("Mano paukščiai");

        var added = await AddAsync(id, Word("Brzukas", "Little stork"));

        Assert.Equal(1, added.GetProperty("added").GetInt32());
        Assert.Equal(1, Assert.Single(added.GetProperty("problems").EnumerateArray()).GetProperty("line").GetInt32());
        Assert.Equal(1, Assert.Single(await LinesAsync(id)).GetProperty("problems").GetArrayLength());
    }

    [PostgresFact]
    public async Task ACorrectedLineWaitsForANewCheckWhateverChanged()
    {
        var line = await FindPhraseAsync();
        var lineId = Text(line, "id")!;
        var seen = await CheckAsync(lineId);
        Assert.Equal("right", Text(await FindAsync(lineId), "check"));
        var written = line.GetProperty("written");

        var changed = await _claude.UseAsync("change_line", new
        {
            id = lineId,
            version = Version(line),
            line = new
            {
                kind = "phrase",
                lt = Text(written, "lt"),
                en = Text(written, "en"),
                alternatives = (string[])["Štai mano kambarys."],
                decoys = Array.Empty<string>(),
            },
        });

        Assert.True(changed.GetProperty("isDone").GetBoolean());
        var now = changed.GetProperty("line");
        Assert.Equal((false, null), (now.GetProperty("isReady").GetBoolean(), Text(now, "check")));
        Assert.Equal(0, (await MarkReadyAsync("kambarys", [now])).GetProperty("ready").GetInt32());

        // Someone can still have the line on their screen as it was before.
        await CheckAsync(lineId, seen);
        Assert.Equal(0, (await MarkReadyAsync("kambarys", [now])).GetProperty("ready").GetInt32());

        // Saying that it's ready is a change too, and mustn't undo the check that it needs.
        await CheckAsync(lineId);
        Assert.Equal(1, (await MarkReadyAsync("kambarys", [now])).GetProperty("ready").GetInt32());
        Assert.Equal("right", Text(await FindAsync(lineId), "check"));
    }

    [PostgresFact]
    public async Task WhatSomeoneElseWroteFirstStays()
    {
        var id = await AddTopicAsync("Mano miestas");
        await AddAsync(id, Word("gatvė", "street"));
        var line = Assert.Single(await LinesAsync(id));
        var lineId = Text(line, "id");
        using var saved = await _ona.Browser.PutAsJsonAsync(
            $"/api/admin/lines/{lineId}",
            new { version = Version(line), line = new { kind = "word", lt = "gatvė", en = "a street" }, isHeld = true });
        saved.EnsureSuccessStatusCode();

        var tooLate = await _claude.UseAsync(
            "change_line", new { id = lineId, version = Version(line), line = new { kind = "word", lt = "gatvė", en = "road" } });
        Assert.False(tooLate.GetProperty("isDone").GetBoolean());
        Assert.Equal("a street", Text(tooLate.GetProperty("line").GetProperty("written"), "en"));
        Assert.False((await _claude.UseAsync("take_out_line", new { id = lineId, version = Version(line) })).GetProperty("isDone").GetBoolean());

        var taken = await _claude.UseAsync("take_out_line", new { id = lineId, version = Version(tooLate.GetProperty("line")) });
        Assert.True(taken.GetProperty("line").GetProperty("isOut").GetBoolean());
    }

    [PostgresFact]
    public async Task ATopicIsOnlyChangedAsItWasSeen()
    {
        var id = await AddTopicAsync("Mano virtuvė");
        var seen = TopicOf("Mano virtuvė");

        Assert.Equal(id, await AddTopicAsync("Mano virtuvė"));
        await _claude.UseAsync("change_topic", new { id, seen, topic = TopicOf("Mūsų virtuvė", lessons: 2) });
        var refused = await _claude.FailAsync("change_topic", new { id, seen, topic = TopicOf("Virtuvė") });

        Assert.Contains("Someone has changed the topic since", refused, StringComparison.Ordinal);
        var topic = await _claude.UseAsync("get_topic", new { id });
        Assert.Equal(("Mūsų virtuvė", 2), (Text(topic, "name"), topic.GetProperty("lessons").GetArrayLength()));
    }

    [PostgresFact]
    public async Task TheHistorySaysThatItWasClaude()
    {
        var id = await AddTopicAsync("Mano žaislai");
        await AddAsync(id, Word("lėlė", "doll"));
        var line = Assert.Single(await LinesAsync(id));
        using var saved = await _ona.Browser.PutAsJsonAsync(
            $"/api/admin/lines/{Text(line, "id")}",
            new { version = Version(line), line = new { kind = "word", lt = "lėlė", en = "a doll" }, isHeld = true });
        saved.EnsureSuccessStatusCode();

        var all = (await ReadAsync("history")).GetProperty("entries").EnumerateArray().Take(3);
        Assert.Equal([("Ona", false), ("Ona", true), ("Ona", true)], all.Select(WhoOf));
        var found = (await ReadAsync("history?words=claude")).GetProperty("entries").EnumerateArray().ToList();
        Assert.NotEmpty(found);
        Assert.All(found, entry => Assert.Equal(("Ona", true), WhoOf(entry)));
        var ofLine = (await ReadAsync($"lines/{Text(line, "id")}")).GetProperty("history").EnumerateArray();
        Assert.Equal([("Ona", false), ("Ona", true)], ofLine.Select(WhoOf));

        static (string?, bool) WhoOf(JsonElement entry) => (Text(entry, "by"), entry.GetProperty("isWithClaude").GetBoolean());
    }

    [PostgresFact]
    public async Task NothingIsWrittenWhileTheCourseComesFromGit()
    {
        using var online = new Panel(released, services => services.AddScoped(provider => new CourseEditing(
            provider.GetRequiredService<ICourseEditor>(),
            new ConfigurationBuilder().Build(),
            new HostingEnvironment { EnvironmentName = "Production" })));
        var (_, secret) = await Panel.MakeKeyAsync(await online.NewMemberAsync(Role.Admin));
        await using var claude = await ClaudeClient.ConnectAsync(online.NewBrowser(), secret);
        var line = new { kind = "word", lt = "lova", en = "bed" };

        foreach (var (tool, input) in ((string, object)[])
        [
            ("add_topic", new { topic = TopicOf("Mano sodas") }),
            ("change_topic", new { id = "kambarys", seen = TopicOf("Mano sodas"), topic = TopicOf("Sodas") }),
            ("add_lines", new { topicId = "kambarys", lines = new[] { Word("sodas", "garden") } }),
            ("change_line", new { id = "1w-lova", version = 1, line }),
            ("take_out_line", new { id = "1w-lova", version = 1 }),
            ("mark_ready", new { topicId = "kambarys", lines = new[] { new { id = "1w-lova", version = 1 } } }),
        ])
        {
            Assert.Contains("comes from git", await claude.FailAsync(tool, input), StringComparison.Ordinal);
        }
    }

    private async Task<string> AddTopicAsync(string name) =>
        Text(await _claude.UseAsync("add_topic", new { topic = TopicOf(name) }), "id")!;

    private Task<JsonElement> AddAsync(string topicId, params object[] lines) => _claude.UseAsync("add_lines", new { topicId, lines });

    private Task<JsonElement> MarkReadyAsync(string topicId, IEnumerable<JsonElement> lines) => _claude.UseAsync(
        "mark_ready", new { topicId, lines = lines.Select(line => new { id = Text(line, "id"), version = Version(line) }) });

    private async Task<IReadOnlyList<JsonElement>> LinesAsync(string topicId) =>
    [
        .. (await _claude.UseAsync("get_topic", new { id = topicId })).GetProperty("lessons").EnumerateArray()
            .SelectMany(lesson => lesson.GetProperty("lines").EnumerateArray()),
    ];

    private async Task<JsonElement> FindPhraseAsync() =>
        (await LinesAsync("kambarys")).First(line => Text(line.GetProperty("written"), "kind") == "phrase");

    private async Task<JsonElement> FindAsync(string lineId) =>
        (await LinesAsync("kambarys")).Single(line => Text(line, "id") == lineId);

    /// <param name="seen">The hash of what was on the screen. Null for the line as it is now.</param>
    /// <returns>The hash.</returns>
    private async Task<string> CheckAsync(string lineId, string? seen = null)
    {
        var line = (await ReadAsync("lines")).GetProperty("lines").EnumerateArray().Single(line => Text(line, "id") == lineId);
        var hash = seen ?? Text(line, "textHash")!;
        var check = new { id = Guid.NewGuid(), lineId, subject = "text", hash, isRight = true, at = DateTimeOffset.UtcNow };
        using var saved = await _ona.Browser.PostAsJsonAsync(
            "/api/admin/checks", new { by = _ona.Learner, checks = new[] { check }, takenBack = Array.Empty<Guid>() });
        saved.EnsureSuccessStatusCode();
        return hash;
    }

    private Task<JsonElement> ReadAsync(string what) => _ona.Browser.GetFromJsonAsync<JsonElement>($"/api/admin/{what}");

    private static object Word(string lt, string en, int lesson = 1) => new { lesson, isPractice = false, line = new { kind = "word", lt, en } };

    private static object TopicOf(string name, int lessons = 1) =>
        new { name, translation = "Something of mine", grammar = "", level = 1, after = "raides", lessons };

    private static uint Version(JsonElement line) => line.GetProperty("version").GetUInt32();

    private static string? Text(JsonElement from, string name) => from.TryGetProperty(name, out var value) ? value.GetString() : null;
}
