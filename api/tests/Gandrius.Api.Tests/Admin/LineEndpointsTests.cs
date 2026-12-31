using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Gandrius.Api.Tests.Course;
using Gandrius.Application.Admin;
using Gandrius.Application.Course;
using Gandrius.Domain.Course;
using Gandrius.Tests.Support;
using Microsoft.Extensions.DependencyInjection;
using ReleasedCourse = Gandrius.Api.Tests.Course.ReleasedCourse;

namespace Gandrius.Api.Tests.Admin;

public sealed class LineEndpointsTests(ReleasedCourse released) : IClassFixture<ReleasedCourse>, IDisposable
{
    private readonly Panel? _panel = TestDatabase.IsAvailable ? new Panel(released) : null;

    public void Dispose() => _panel?.Dispose();

    [PostgresFact]
    public async Task TheListIsTheDraftNextToWhatLearnersHave()
    {
        var editor = await _panel!.NewMemberAsync(Role.Editor);
        await RewriteAsync("1p-megstu-ledus", new Phrase("Aš megstu ledus.", "I like ice cream.", [], []));
        await RewriteAsync("1d-nemegstu-pieno", new FramedDrill("Nemėgstu {pienas:xyz}.", "I don’t like milk.", "nemėgti", []));

        var answer = await editor.Browser.GetFromJsonAsync<JsonElement>("/api/admin/lines");

        var lines = answer.GetProperty("lines").EnumerateArray().ToDictionary(line => Text(line, "id")!);
        Assert.Equal(("changed", "Aš megstu ledus."), (Text(lines["1p-megstu-ledus"], "change"), Text(lines["1p-megstu-ledus"], "lt")));
        Assert.Equal(["not in the dictionary: megstu"], TextsOf(lines["1p-megstu-ledus"], "problems"));

        // The rules can't finish it, so it's there as it was written.
        Assert.Equal("Nemėgstu {pienas:xyz}.", Text(lines["1d-nemegstu-pieno"], "lt"));
        Assert.Single(TextsOf(lines["1d-nemegstu-pieno"], "problems"));
        Assert.Equal(("none", 0), (Text(lines["w-kate"], "change"), lines["w-kate"].GetProperty("problems").GetArrayLength()));

        var food = answer.GetProperty("topics").EnumerateArray().Single(topic => Text(topic, "id") == "maistas");
        Assert.Equal("1w-duona", food.GetProperty("lessons")[0][0].GetString());
    }

    [PostgresFact]
    public async Task TheRulesSayWhichFormsGoWithThem()
    {
        var editor = await _panel!.NewMemberAsync(Role.Editor);

        var rules = (await editor.Browser.GetFromJsonAsync<JsonElement>("/api/admin/rules"))
            .EnumerateArray().ToDictionary(rule => Text(rule, "name")!);

        Assert.Equal(["gen"], TextsOf(rules["nemėgti"], "forms"));
        Assert.Equal("be (without) takes the genitive", Text(rules["be"], "reason"));
        Assert.Equal(["prs", "pst", "fut"], TextsOf(rules["person"], "forms"));
    }

    [PostgresFact]
    public async Task OneLineIsThereAsItsWrittenAndAsLearnersGetIt()
    {
        var editor = await _panel!.NewMemberAsync(Role.Editor);

        var line = await editor.Browser.GetFromJsonAsync<JsonElement>("/api/admin/lines/1d-megstu-suri");

        var written = line.GetProperty("written");
        Assert.Equal(("frame", "Mėgstu {sūris:acc}.", "mėgti"), (Text(written, "kind"), Text(written, "frame"), Text(written, "rule")));
        Assert.Equal(("drill", "Mėgstu sūr[į]."), (Text(line.GetProperty("finished"), "kind"), Text(line.GetProperty("live"), "lt")));
        var use = line.GetProperty("usedIn")[0];
        Assert.Equal(("maistas", 1, false), (Text(use, "topicId"), use.GetProperty("lesson").GetInt32(), use.GetProperty("isPractice").GetBoolean()));

        using var unknown = await editor.Browser.GetAsync("/api/admin/lines/nothing");
        Assert.Equal(HttpStatusCode.NotFound, unknown.StatusCode);
    }

    [PostgresFact]
    public async Task APreviewSaysWhatsWrongAndSavesNothing()
    {
        var editor = await _panel!.NewMemberAsync(Role.Editor);

        var drill = await PreviewAsync(editor, new { kind = "frame", frame = "Nemegstu {kava:xyz}.", en = "I don’t like coffee.", rule = "nemėgti", avoid = Array.Empty<string>() });
        var word = await PreviewAsync(editor, new { kind = "word", lt = "Gandriukas", en = "Little stork" });

        // The rules can't finish it, and the word before the gap is wrong too.
        var problems = drill.GetProperty("problems").EnumerateArray().ToList();
        Assert.Equal([null, "Nemegstu"], problems.Select(problem => Text(problem, "unknownWord")));
        Assert.Contains("Nemėgstu", TextsOf(problems[1], "suggestions"));
        Assert.Equal("Gandriukas", Text(word.GetProperty("finished"), "lt"));
        var lines = await editor.Browser.GetFromJsonAsync<JsonElement>("/api/admin/lines");
        Assert.DoesNotContain(lines.GetProperty("lines").EnumerateArray(), line => Text(line, "id") == "1x-new");
    }

    [PostgresFact]
    public async Task APairGetsItsWrongAnswer()
    {
        var editor = await _panel!.NewMemberAsync(Role.Editor);

        var good = await PreviewAsync(
            editor, new { kind = "pair", lt = "[Šunį] mato katė.", en = "The cat [sees] the dog.", who = "w-kate", whom = "w-suo" });
        var bad = await PreviewAsync(
            editor, new { kind = "pair", lt = "Šunį mato katė.", en = "The cat [sees] the dog.", who = "w-kate", whom = "w-suo" });

        var pair = good.GetProperty("finished");
        Assert.Equal(("Šunį mato katė.", "The dog sees the cat."), (Text(pair, "lt"), Text(pair, "swapped")));
        Assert.Equal("accusative", Text(pair, "form"));
        Assert.Equal(JsonValueKind.Null, bad.GetProperty("finished").ValueKind);
    }

    [PostgresFact]
    public async Task ANumberGetsOthersToChooseFrom()
    {
        var editor = await _panel!.NewMemberAsync(Role.Editor);

        var good = await PreviewAsync(editor, new { kind = "number", lt = "Trys.", en = "Three.", shows = "3" });
        var bad = await PreviewAsync(editor, new { kind = "number", lt = "Trys.", en = "Three.", shows = "three" });

        var number = good.GetProperty("finished");
        Assert.Equal(["13", "30", "33"], number.GetProperty("decoys").EnumerateArray().Select(each => each.GetString()));
        Assert.Equal("Which number is it?", Text(number, "question"));
        Assert.Equal(JsonValueKind.Null, bad.GetProperty("finished").ValueKind);
    }

    [PostgresFact]
    public async Task ATableIsFilledInFromItsVerbAndTime()
    {
        var editor = await _panel!.NewMemberAsync(Role.Editor);

        var good = await PreviewAsync(editor, new { kind = "table", lt = "gerti", en = "to drink", form = "prs" });
        var bad = await PreviewAsync(editor, new { kind = "table", lt = "gerti", en = "to drink", form = "imp" });

        var table = good.GetProperty("finished");
        Assert.Equal(("table", "gerti", "present"), (Text(table, "kind"), Text(table, "lt"), Text(table, "form")));
        Assert.Equal(["geriu", "geri", "geria", "geriame", "geriate"], TextsOf(table, "forms"));
        Assert.Equal(JsonValueKind.Null, bad.GetProperty("finished").ValueKind);
        Assert.Single(bad.GetProperty("problems").EnumerateArray());
    }

    [PostgresFact]
    public async Task APreviewOffersWordsThatOnlyDifferInTheirMarks()
    {
        var editor = await _panel!.NewMemberAsync(Role.Editor);

        var preview = await PreviewAsync(
            editor, new { kind = "phrase", lt = "Aš megstu kavą.", en = "I like coffee.", alternatives = Array.Empty<string>(), decoys = Array.Empty<string>() });

        var problem = Assert.Single(preview.GetProperty("problems").EnumerateArray());
        Assert.Equal("megstu", Text(problem, "unknownWord"));
        Assert.Contains("mėgstu", TextsOf(problem, "suggestions"));
    }

    [PostgresTheory]
    [InlineData("", "cat")]
    [InlineData("katė", " ")]
    public async Task ALineWithoutTextIsRefused(string lt, string en)
    {
        var editor = await _panel!.NewMemberAsync(Role.Editor);
        using var answer = await editor.Browser.PostAsJsonAsync(
            "/api/admin/lines/preview", new { id = "1x-new", line = new { kind = "word", lt, en } });
        Assert.Equal(HttpStatusCode.BadRequest, answer.StatusCode);
    }

    [PostgresFact]
    public async Task SpacesAroundSyllablesCountAsLetters()
    {
        var editor = await _panel!.NewMemberAsync(Role.Editor);
        using var answer = await editor.Browser.PostAsJsonAsync(
            "/api/admin/lines/preview",
            new { id = "1x-new", line = new { kind = "word", lt = "kava", en = "coffee", syllables = "ka-VA".PadRight(201) } });
        Assert.Equal(HttpStatusCode.BadRequest, answer.StatusCode);
    }

    [PostgresFact]
    public async Task ANullInAListIsRefused()
    {
        var editor = await _panel!.NewMemberAsync(Role.Editor);
        using var answer = await editor.Browser.PostAsJsonAsync("/api/admin/lines/preview", new
        {
            id = "1x-new",
            line = new { kind = "drill", lt = "kav[a]", en = "coffee", options = new object?[] { null }, tip = "-a" },
        });
        Assert.Equal(HttpStatusCode.BadRequest, answer.StatusCode);
    }

    private static string? Text(JsonElement from, string name) => from.GetProperty(name).GetString();

    private static IEnumerable<string?> TextsOf(JsonElement from, string name) =>
        from.GetProperty(name).EnumerateArray().Select(text => text.GetString());

    private static async Task<JsonElement> PreviewAsync(Panel.Person editor, object line)
    {
        using var answer = await editor.Browser.PostAsJsonAsync("/api/admin/lines/preview", new { id = "1x-new", line });
        Assert.Equal(HttpStatusCode.OK, answer.StatusCode);
        return await answer.Content.ReadFromJsonAsync<JsonElement>();
    }

    private async Task RewriteAsync(string lineId, LineContent content)
    {
        await using var scope = _panel!.Services.CreateAsyncScope();
        await scope.ServiceProvider.GetRequiredService<ICourseEditor>()
            .RewriteAsync(scope.ServiceProvider.GetRequiredService<ICourseDraftStore>(), lineId, content);
    }
}
