using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Gandrius.Application.Admin;
using Gandrius.Tests.Support;
using ReleasedCourse = Gandrius.Api.Tests.Course.ReleasedCourse;

namespace Gandrius.Api.Tests.Admin;

public sealed class TopicEndpointsTests(ReleasedCourse released) : IClassFixture<ReleasedCourse>, IDisposable
{
    private readonly Panel? _panel = TestDatabase.IsAvailable ? new Panel(released) : null;

    public void Dispose() => _panel?.Dispose();

    [PostgresFact]
    public async Task ANewTopicReachesLearnersOnceAllOfItIsReady()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin, "Ona");
        using var made = await ona.Browser.PostAsJsonAsync("/api/admin/topics", TopicOf(" Mano skaičiai "));
        var id = Text(await made.Content.ReadFromJsonAsync<JsonElement>(), "id");
        Assert.Equal("mano-skaiciai", id);
        using var added = await ona.Browser.PostAsJsonAsync("/api/admin/lines", new
        {
            topicId = id,
            lesson = 1,
            isPractice = false,
            isHeld = true,
            line = new { kind = "word", lt = "vienas", en = "one" },
        });
        var line = await added.Content.ReadFromJsonAsync<JsonElement>();

        var changes = await ReadAsync(ona, "changes");
        Assert.True(changes.GetProperty("isSame").GetBoolean());
        Assert.Equal(("mano-skaiciai", "waiting"), TopicIn(changes));
        Assert.True(changes.GetProperty("lines")[0].GetProperty("waits").GetBoolean());
        var listed = (await ReadAsync(ona, "lines")).GetProperty("topics").EnumerateArray().Take(2).ToList();
        Assert.Equal(["raides", "mano-skaiciai"], listed.Select(topic => Text(topic, "id")));
        Assert.Equal(["live", "waiting"], listed.Select(topic => Text(topic, "state")));
        Assert.Equal(0, listed[1].GetProperty("problems").GetArrayLength());

        var seen = new { lines = new[] { new { id = Text(line, "id"), version = line.GetProperty("version").GetUInt32() } } };
        Assert.Equal(0, await MarkReadyAsync());
        await SayThatItIsRightAsync(ona, Text(line, "id")!);
        Assert.Equal(1, await MarkReadyAsync());
        changes = await ReadAsync(ona, "changes");
        Assert.Equal(("mano-skaiciai", "ready"), TopicIn(changes));
        Assert.DoesNotContain("mano-skaiciai", await CourseAsync(), StringComparison.Ordinal);
        using var release = await ona.Browser.PostAsJsonAsync("/api/admin/releases", new { seen = Text(changes, "seen"), note = "Numbers" });

        Assert.Equal(HttpStatusCode.OK, release.StatusCode);
        Assert.Contains("mano-skaiciai", await CourseAsync(), StringComparison.Ordinal);
        using var moved = await ChangeAsync(ona, id!, TopicOf("Mano skaičiai"), TopicOf("Mano skaičiai", lessons: 2));
        Assert.Equal((HttpStatusCode.Conflict, "not-possible"), (moved.StatusCode, await ProblemAsync(moved)));

        async Task<int> MarkReadyAsync()
        {
            using var ready = await ona.Browser.PostAsJsonAsync($"/api/admin/topics/{id}/ready", seen);
            return (await ready.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("number").GetInt32();
        }

        async Task<string> CourseAsync() => await _panel.NewBrowser().GetStringAsync("/api/course");
    }

    [PostgresFact]
    public async Task ChangesOfATopicAreInTheHistory()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin, "Ona");
        var before = TopicOf("Laikas");
        using var made = await ona.Browser.PostAsJsonAsync("/api/admin/topics", before);

        using var changed = await ChangeAsync(ona, "laikas", before, new { name = "Laikas", translation = "Time", grammar = "", level = 2, after = (string?)null, lessons = 1 });
        using var late = await ChangeAsync(ona, "laikas", before, TopicOf("Kiek valandų?"));

        Assert.Equal(HttpStatusCode.NoContent, changed.StatusCode);
        Assert.Equal((HttpStatusCode.Conflict, "changed-since"), (late.StatusCode, await ProblemAsync(late)));
        var entries = (await ReadAsync(ona, "history?part=course")).GetProperty("entries").EnumerateArray()
            .Where(entry => Text(entry, "topicId") == "laikas").ToList();
        Assert.Equal(["topic-changed", "topic-added"], entries.Select(entry => Text(entry, "kind")));
        Assert.Equal(("Ona", "Laikas"), (Text(entries[0], "by"), Text(entries[0], "about")));
        Assert.Equal(
            [("english", "Numbers", "Time"), ("grammar", "One to ten", null), ("place", "Level 1, after Raidės", "Level 2, the first one")],
            entries[0].GetProperty("changes").EnumerateArray()
                .Select(field => (Text(field, "field"), Text(field, "before"), Text(field, "after"))));
    }

    [PostgresFact]
    public async Task ATopicWithoutANameOrAPlaceIsRefused()
    {
        var ona = await _panel!.NewMemberAsync(Role.Editor);

        using var nameless = await ona.Browser.PostAsJsonAsync("/api/admin/topics", TopicOf(" "));
        using var tooLong = await ona.Browser.PostAsJsonAsync("/api/admin/topics", TopicOf("Skaičiai", lessons: 11));
        using var nowhere = await ona.Browser.PostAsJsonAsync("/api/admin/topics", TopicOf("Skaičiai", after: "nothing"));

        Assert.Equal((HttpStatusCode.BadRequest, HttpStatusCode.BadRequest), (nameless.StatusCode, tooLong.StatusCode));
        Assert.Equal((HttpStatusCode.Conflict, "not-possible"), (nowhere.StatusCode, await ProblemAsync(nowhere)));
    }

    [PostgresFact]
    public async Task AListIsTriedOutAndThenAddedOnce()
    {
        var ona = await _panel!.NewMemberAsync(Role.Editor, "Ona");
        using var made = await ona.Browser.PostAsJsonAsync("/api/admin/topics", TopicOf("Mano spalvos"));
        const string Lines = "/api/admin/topics/mano-spalvos/lines";
        var list = new
        {
            lines = new[]
            {
                LineOf(new { kind = "word", lt = "raudona", en = "red" }),
                LineOf(new { kind = "word", lt = "raudonna", en = "red" }),
                LineOf(new { kind = "frame", frame = "Be {spalva:gen}.", en = "Without a colour.", rule = "be", avoid = Array.Empty<string>() }),
                LineOf(new { kind = "table", lt = "gerti", en = "to drink", form = "prs" }),
                LineOf(new { kind = "pair", lt = "[Šunį] mato katė.", en = "The cat [sees] the dog.", who = "w-kate", whom = "w-suo" }),
                LineOf(new { kind = "number", lt = "Pusė keturių.", en = "Half past three.", shows = "3:30" }),
            },
        };

        using var preview = await ona.Browser.PostAsJsonAsync($"{Lines}/preview", list);
        var tried = (await preview.Content.ReadFromJsonAsync<JsonElement>()).EnumerateArray().ToList();
        Assert.All(tried, line => Assert.True(line.GetProperty("isNew").GetBoolean()));
        Assert.Equal([0, 1, 0], tried.Take(3).Select(line => line.GetProperty("problems").GetArrayLength()));
        Assert.Equal("raudonna", Text(tried[1].GetProperty("problems")[0], "unknownWord"));

        foreach (var number in new[] { 6, 0 })
        {
            using var added = await ona.Browser.PostAsJsonAsync(Lines, list);
            Assert.Equal(number, (await added.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("number").GetInt32());
        }

        var lines = (await ReadAsync(ona, "lines")).GetProperty("lines").EnumerateArray()
            .Where(line => Text(line, "topicId") == "mano-spalvos").ToList();
        Assert.Equal(6, lines.Count);
        Assert.All(lines, line => Assert.True(line.GetProperty("isHeld").GetBoolean()));
    }

    [PostgresFact]
    public async Task AListWithSomethingThatCantBeSavedIsRefused()
    {
        var ona = await _panel!.NewMemberAsync(Role.Editor);
        var word = new { kind = "word", lt = "labas", en = "hello" };
        object?[][] lists =
        [
            [],
            [null],
            [LineOf(word), LineOf(new { kind = "word", lt = "labas", en = " " })],
            [LineOf(word, isPractice: true)],
            [LineOf(new { kind = "table", lt = "gerti", en = "to drink", form = "prs" }, isPractice: true)],
            [LineOf(new { kind = "drill", lt = "kav[a]", en = "coffee", options = new[] { new { text = "a" }, new { text = "ą" } }, tip = "-a" })],
            [.. Enumerable.Repeat(LineOf(word), 201)],
        ];
        foreach (var lines in lists)
        {
            using var refused = await ona.Browser.PostAsJsonAsync("/api/admin/topics/raides/lines", new { lines });
            Assert.Equal(HttpStatusCode.BadRequest, refused.StatusCode);
        }

        using var nowhere = await ona.Browser.PostAsJsonAsync("/api/admin/topics/raides/lines", new { lines = new[] { LineOf(word, lesson: 9) } });
        Assert.Equal((HttpStatusCode.Conflict, "not-possible"), (nowhere.StatusCode, await ProblemAsync(nowhere)));
        using var untried = await ona.Browser.PostAsJsonAsync("/api/admin/topics/nothing/lines/preview", new { lines = new[] { LineOf(word) } });
        Assert.Equal(HttpStatusCode.NotFound, untried.StatusCode);
    }

    [PostgresFact]
    public async Task OnlyATopicWithoutLessonsCanStayWithoutThem()
    {
        var ona = await _panel!.NewMemberAsync(Role.Editor);
        var (planned, made) = (TopicOf("Skaičiai", lessons: 0), TopicOf("Skaičiai"));

        using var added = await ona.Browser.PostAsJsonAsync("/api/admin/topics", planned);
        using var emptied = await ChangeAsync(ona, "nothing", seen: made, planned);
        using var kept = await ChangeAsync(ona, "nothing", seen: planned, planned);

        Assert.Equal(
            [HttpStatusCode.BadRequest, HttpStatusCode.BadRequest, HttpStatusCode.NotFound],
            new[] { added, emptied, kept }.Select(answer => answer.StatusCode));
    }

    [PostgresFact]
    public async Task OnlyLinesOfATopicThatIsThereCanBecomeReady()
    {
        var ona = await _panel!.NewMemberAsync(Role.Editor);
        var one = new { id = "1w-labas", version = 1 };

        using var none = await ona.Browser.PostAsJsonAsync("/api/admin/topics/raides/ready", new { lines = Array.Empty<object>() });
        using var tooMany = await ona.Browser.PostAsJsonAsync("/api/admin/topics/raides/ready", new { lines = Enumerable.Repeat(one, 501) });
        using var nowhere = await ona.Browser.PostAsJsonAsync("/api/admin/topics/nothing/ready", new { lines = new[] { one } });

        Assert.Equal(
            [HttpStatusCode.BadRequest, HttpStatusCode.BadRequest, HttpStatusCode.NotFound],
            new[] { none, tooMany, nowhere }.Select(answer => answer.StatusCode));
    }

    private static async Task SayThatItIsRightAsync(Panel.Person person, string id)
    {
        var line = (await ReadAsync(person, "lines")).GetProperty("lines").EnumerateArray().Single(line => Text(line, "id") == id);
        var check = new { id = Guid.NewGuid(), lineId = id, subject = "text", hash = Text(line, "textHash"), isRight = true, at = DateTimeOffset.UtcNow };
        using var saved = await person.Browser.PostAsJsonAsync(
            "/api/admin/checks", new { by = person.Learner, checks = new[] { check }, takenBack = Array.Empty<Guid>() });
        saved.EnsureSuccessStatusCode();
    }

    private static object LineOf(object line, int lesson = 1, bool isPractice = false) => new { lesson, isPractice, line };

    private static object TopicOf(string name, string after = "raides", int lessons = 1) =>
        new { name, translation = "Numbers", grammar = "One to ten", level = 1, after, lessons };

    private static Task<HttpResponseMessage> ChangeAsync(Panel.Person person, string id, object seen, object topic) =>
        person.Browser.PutAsJsonAsync($"/api/admin/topics/{id}", new { seen, topic });

    private static Task<JsonElement> ReadAsync(Panel.Person person, string what) =>
        person.Browser.GetFromJsonAsync<JsonElement>($"/api/admin/{what}");

    private static async Task<string?> ProblemAsync(HttpResponseMessage answer) =>
        Text(await answer.Content.ReadFromJsonAsync<JsonElement>(), "problem");

    private static (string?, string?) TopicIn(JsonElement changes)
    {
        var topic = Assert.Single(changes.GetProperty("topics").EnumerateArray(), topic => Text(topic, "id") == "mano-skaiciai");
        return (Text(topic, "id"), Text(topic, "state"));
    }

    private static string? Text(JsonElement from, string name) => from.GetProperty(name).GetString();
}
