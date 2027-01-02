using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Gandrius.Application.Admin;
using Gandrius.Tests.Support;
using ReleasedCourse = Gandrius.Api.Tests.Course.ReleasedCourse;

namespace Gandrius.Api.Tests.Admin;

public sealed class TalkEndpointsTests(ReleasedCourse released) : IClassFixture<ReleasedCourse>, IDisposable
{
    /// <summary>Only with words that the course teaches before it.</summary>
    /// <param name="firstLine">A list doesn't add a talk again when it has the same lines as one that's there.</param>
    internal static object TalkOf(string title, string firstLine = "Ar mėgsti pieną?") => new
    {
        kind = "talk",
        en = title,
        people = new[] { new { name = "Ona", voice = "rima" }, new { name = "Jonas", voice = "zilvinas" } },
        turns = new[]
        {
            new { who = "Ona", lt = firstLine, en = "Do you like milk?" },
            new { who = "Jonas", lt = "Man patinka obuoliai.", en = "I like apples." },
        },
        questions = new object[]
        {
            new { question = "What does Jonas like?", answer = "Apples", wrong = new[] { "Milk", "Bread" } },
            new { replyTo = 1, wrong = new[] { "Ar mėgsti pieną?", "Duona." } },
        },
    };

    private readonly Panel? _panel = TestDatabase.IsAvailable ? new Panel(released) : null;

    public void Dispose() => _panel?.Dispose();

    [PostgresFact]
    public async Task ATalkGoesFromThePanelToLearnersAndBackToGit()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin, "Ona");

        using var added = await AddAsync(ona, TalkOf(" At the market "), isPractice: true);
        var line = await added.Content.ReadFromJsonAsync<JsonElement>();

        var id = Text(line, "id");
        Assert.Equal("1s-at-the-market", id);
        Assert.Empty(line.GetProperty("problems").EnumerateArray());
        Assert.Equal("At the market", Text(line.GetProperty("written"), "en"));
        Assert.Equal("What does Jonas say?", Text(line.GetProperty("finished").GetProperty("questions")[1], "question"));
        var changes = await ona.Browser.GetFromJsonAsync<JsonElement>("/api/admin/changes");
        var change = Assert.Single(changes.GetProperty("lines").EnumerateArray());
        Assert.Equal("Ar mėgsti pieną? Man patinka obuoliai.", Text(change.GetProperty("line"), "lt"));

        using var release = await ona.Browser.PostAsJsonAsync("/api/admin/releases", new { seen = Text(changes, "seen"), note = "" });
        var version = (await release.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("number").GetInt32();

        var learner = _panel.NewBrowser();
        var items = await learner.GetFromJsonAsync<JsonElement>($"/api/course/{version}/items");
        Assert.Contains(items.GetProperty("items").EnumerateArray(), item => Text(item, "id") == id && Text(item, "kind") == "talk");
        var source = await learner.GetFromJsonAsync<JsonElement>($"/api/course/releases/{version}/source");
        var content = source.GetProperty("lines").EnumerateArray().Single(each => Text(each, "id") == id).GetProperty("content");
        Assert.Equal(("talk", "At the market"), (Text(content, "kind"), Text(content, "translation")));
        Assert.Equal(1, content.GetProperty("questions")[1].GetProperty("replyTo").GetInt32());
    }

    [PostgresFact]
    public async Task ATalkInALessonIsAProblemOfItsTopic()
    {
        var ona = await _panel!.NewMemberAsync(Role.Editor);

        using var added = await AddAsync(ona, TalkOf("At home"), isPractice: false);

        var line = await added.Content.ReadFromJsonAsync<JsonElement>();
        var food = (await ona.Browser.GetFromJsonAsync<JsonElement>("/api/admin/lines")).GetProperty("topics").EnumerateArray()
            .Single(topic => Text(topic, "id") == "maistas");
        Assert.Contains("1s-at-home", Assert.Single(food.GetProperty("problems").EnumerateArray()).GetString(), StringComparison.Ordinal);
        await TakeOutAsync(ona, line);
    }

    [PostgresFact]
    public async Task EachLineOfATalkSaysWhatItPlays()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin);
        using var added = await AddAsync(ona, TalkOf("At the farm"), isPractice: true);
        var line = await added.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(("rima", null, 0, null), await ReadFirstTurnAsync());

        await MakeAsync("zilvinas");
        var hers = await MakeAsync("rima");
        Assert.Equal(("rima", null, 1, hers), await ReadFirstTurnAsync());

        using var chosen = await ona.Browser.PutAsJsonAsync(
            "/api/admin/spoken", new { lineId = "1s-at-the-farm", text = "Ar mėgsti pieną?", hash = hers, inTalksBy = "rima" });
        Assert.Equal(HttpStatusCode.NoContent, chosen.StatusCode);
        Assert.Equal(("rima", hers, 0, null), await ReadFirstTurnAsync());
        await TakeOutAsync(ona, line);

        async Task<(string? Voice, string? Played, int NewOnes, string? Newest)> ReadFirstTurnAsync()
        {
            var lines = await ona.Browser.GetFromJsonAsync<JsonElement>("/api/admin/lines");
            var talk = lines.GetProperty("lines").EnumerateArray().Single(each => Text(each, "id") == "1s-at-the-farm");
            Assert.Equal("What does Jonas say?", Text(talk.GetProperty("talk").GetProperty("questions")[1], "question"));
            var turn = talk.GetProperty("talk").GetProperty("turns")[0];
            return (Text(turn, "voice"), HashOf(turn, "recording"), turn.GetProperty("newRecordings").GetInt32(), HashOf(turn, "newest"));
        }

        async Task<string?> MakeAsync(string voice)
        {
            const string reads = "Ar mėgsti pieną?";
            using var response = await ona.Browser.PostAsJsonAsync(
                "/api/admin/recordings", new { id = Guid.NewGuid(), text = reads, voice, way = "alone", reads, credits = reads.Length });
            return HashOf(await response.Content.ReadFromJsonAsync<JsonElement>(), "recording");
        }

        static string? HashOf(JsonElement from, string name) =>
            from.GetProperty(name) is { ValueKind: not JsonValueKind.Null } recording ? Text(recording, "hash") : null;
    }

    [PostgresFact]
    public async Task AListCanHaveTalksButOnlyInPractice()
    {
        var ona = await _panel!.NewMemberAsync(Role.Editor);
        const string Lines = "/api/admin/topics/maistas/lines";

        using var misplaced = await ona.Browser.PostAsJsonAsync(Lines, ListOf(isPractice: false));
        Assert.Equal(HttpStatusCode.BadRequest, misplaced.StatusCode);
        using var tried = await ona.Browser.PostAsJsonAsync($"{Lines}/preview", ListOf(isPractice: true));
        Assert.Equal("""[{"isNew":true,"problems":[]}]""", await tried.Content.ReadAsStringAsync());

        using var added = await ona.Browser.PostAsJsonAsync(Lines, ListOf(isPractice: true));
        Assert.Equal(1, (await added.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("number").GetInt32());
        using var again = await ona.Browser.PostAsJsonAsync($"{Lines}/preview", ListOf(isPractice: true));
        Assert.Equal("""[{"isNew":false,"problems":[]}]""", await again.Content.ReadAsStringAsync());
        await TakeOutAsync(ona, await ona.Browser.GetFromJsonAsync<JsonElement>("/api/admin/lines/1s-at-the-zoo"));

        static object ListOf(bool isPractice) => new { lines = new[] { new { lesson = 2, isPractice, line = TalkOf("At the zoo", "Ar mėgsti duoną?") } } };
    }

    private static Task<HttpResponseMessage> AddAsync(Panel.Person person, object line, bool isPractice) =>
        person.Browser.PostAsJsonAsync(
            "/api/admin/lines", new { topicId = "maistas", lesson = 2, isPractice, isHeld = false, line });

    /// <summary>The tests share one course.</summary>
    private static async Task TakeOutAsync(Panel.Person person, JsonElement line)
    {
        using var takenOut = await person.Browser.DeleteAsync(
            $"/api/admin/lines/{Text(line, "id")}?version={line.GetProperty("version").GetUInt32()}");
        Assert.Equal(HttpStatusCode.OK, takenOut.StatusCode);
    }

    private static string? Text(JsonElement from, string name) => from.GetProperty(name).GetString();
}
