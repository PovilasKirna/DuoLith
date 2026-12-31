using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Gandrius.Api.Admin;
using Gandrius.Application.Admin;
using Gandrius.Application.Course;
using Gandrius.Tests.Support;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting.Internal;
using ReleasedCourse = Gandrius.Api.Tests.Course.ReleasedCourse;

namespace Gandrius.Api.Tests.Admin;

public sealed class EditEndpointsTests(ReleasedCourse released) : IClassFixture<ReleasedCourse>, IDisposable
{
    private readonly Panel? _panel = TestDatabase.IsAvailable ? new Panel(released) : null;

    public void Dispose() => _panel?.Dispose();

    [PostgresFact]
    public async Task AChangeIsInTheDraftAndInTheHistory()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin, "Ona");
        var line = await ReadAsync(ona, "w-suo");

        using var saved = await PutAsync(ona, "w-suo", Version(line), new { kind = "word", lt = " šuo ", en = "a dog" }, isHeld: true);

        Assert.Equal(HttpStatusCode.OK, saved.StatusCode);
        var after = await saved.Content.ReadFromJsonAsync<JsonElement>();
        Assert.NotEqual(Version(line), Version(after));
        Assert.Equal(("changed", true, "until-deployment"), (Text(after, "change"), after.GetProperty("isHeld").GetBoolean(), Text(after, "editing")));
        Assert.Equal(("šuo", "a dog"), (Text(after.GetProperty("written"), "lt"), Text(after.GetProperty("written"), "en")));
        var change = after.GetProperty("history")[0];
        Assert.Equal(("changed", "Ona", "dog"), (Text(change, "kind"), Text(change, "by"), Text(change.GetProperty("before"), "en")));
        (string?, string?, string?)[] fields = [("english", "dog", "a dog"), ("ready", "Yes", "Not yet")];
        Assert.Equal(fields, FieldsOf(change));

        var history = await ona.Browser.GetFromJsonAsync<JsonElement>("/api/admin/history?part=course&words=a dog");
        var entry = Assert.Single(history.GetProperty("entries").EnumerateArray());
        Assert.Equal(("line-changed", "šuo", "w-suo"), (Text(entry, "kind"), Text(entry, "about"), Text(entry, "lineId")));
        Assert.Equal(fields, FieldsOf(entry));
    }

    [PostgresFact]
    public async Task WhoeverIsSecondGetsTheLineAsItIsNow()
    {
        var ona = await _panel!.NewMemberAsync(Role.Editor);
        var line = await ReadAsync(ona, "w-kate");
        (await PutAsync(ona, "w-kate", Version(line), new { kind = "word", lt = "katė", en = "a cat" })).Dispose();

        using var second = await PutAsync(ona, "w-kate", Version(line), new { kind = "word", lt = "katė", en = "the cat" });

        Assert.Equal(HttpStatusCode.Conflict, second.StatusCode);
        var conflict = await second.Content.ReadFromJsonAsync<JsonElement>();
        Assert.False(conflict.GetProperty("isEditingOff").GetBoolean());
        Assert.Equal("a cat", Text(conflict.GetProperty("line").GetProperty("written"), "en"));
    }

    [PostgresFact]
    public async Task ALineIsAddedTakenOutAndBroughtBack()
    {
        var ona = await _panel!.NewMemberAsync(Role.Editor);

        using var added = await ona.Browser.PostAsJsonAsync("/api/admin/lines", new
        {
            topicId = "maistas",
            lesson = 1,
            isPractice = false,
            isHeld = false,
            line = new { kind = "word", lt = "agurkas", en = "cucumber" },
        });
        var line = await added.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(("1w-agurkas", "new"), (Text(line, "id"), Text(line, "change")));
        Assert.Equal(("maistas", 1), (Text(line.GetProperty("usedIn")[0], "topicId"), line.GetProperty("usedIn")[0].GetProperty("lesson").GetInt32()));

        using var takenOut = await ona.Browser.DeleteAsync($"/api/admin/lines/1w-agurkas?version={Version(line)}");
        line = await takenOut.Content.ReadFromJsonAsync<JsonElement>();
        Assert.True(line.GetProperty("isOut").GetBoolean());
        var listed = (await ona.Browser.GetFromJsonAsync<JsonElement>("/api/admin/lines")).GetProperty("lines")
            .EnumerateArray().Single(each => Text(each, "id") == "1w-agurkas");
        Assert.Equal((true, "none", "agurkas"), (listed.GetProperty("isOut").GetBoolean(), Text(listed, "change"), Text(listed, "lt")));

        using var back = await ona.Browser.PostAsync($"/api/admin/lines/1w-agurkas/restore?version={Version(line)}", content: null);
        Assert.False((await back.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("isOut").GetBoolean());
    }

    [PostgresFact]
    public async Task AnAllowedWordIsNoProblemAnyMore()
    {
        var ona = await _panel!.NewMemberAsync(Role.Editor);
        var line = new { kind = "word", lt = "Brzukas", en = "Little stork" };
        Assert.Equal(1, await ProblemsAsync());

        using var allowed = await ona.Browser.PostAsJsonAsync("/api/admin/words", new { word = "Brzukas" });

        Assert.Equal(HttpStatusCode.NoContent, allowed.StatusCode);
        Assert.Equal(0, await ProblemsAsync());
        using var two = await ona.Browser.PostAsJsonAsync("/api/admin/words", new { word = "du žodžiai" });
        Assert.Equal(HttpStatusCode.BadRequest, two.StatusCode);

        async Task<int> ProblemsAsync()
        {
            using var preview = await ona.Browser.PostAsJsonAsync("/api/admin/lines/preview", new { id = "1x-new", line });
            return (await preview.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("problems").GetArrayLength();
        }
    }

    [PostgresFact]
    public async Task NothingCanBeSavedWhileTheLiveSiteTakesTheCourseFromGit()
    {
        using var online = new Panel(released, services => services.AddScoped(provider => new CourseEditing(
            provider.GetRequiredService<ICourseEditor>(),
            new ConfigurationBuilder().Build(),
            new HostingEnvironment { EnvironmentName = "Production" })));
        var ona = await online.NewMemberAsync(Role.Admin);
        var line = await ReadAsync(ona, "w-ezys");
        Assert.Equal("off", Text(line, "editing"));

        using var refused = await PutAsync(ona, "w-ezys", Version(line), new { kind = "word", lt = "ežys", en = "a hedgehog" });
        using var word = await ona.Browser.PostAsJsonAsync("/api/admin/words", new { word = "Gandras" });

        Assert.Equal((HttpStatusCode.Conflict, HttpStatusCode.Conflict), (refused.StatusCode, word.StatusCode));
        Assert.True((await refused.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("isEditingOff").GetBoolean());
        Assert.Equal(Version(line), Version(await ReadAsync(ona, "w-ezys")));
    }

    [PostgresFact]
    public async Task AnUnknownLineIsNotFound()
    {
        var ona = await _panel!.NewMemberAsync(Role.Editor);
        using var answer = await PutAsync(ona, "nothing", 1, new { kind = "word", lt = "katė", en = "cat" });
        Assert.Equal(HttpStatusCode.NotFound, answer.StatusCode);
    }

    private static Task<JsonElement> ReadAsync(Panel.Person person, string id) =>
        person.Browser.GetFromJsonAsync<JsonElement>($"/api/admin/lines/{id}");

    private static Task<HttpResponseMessage> PutAsync(
        Panel.Person person, string id, uint version, object line, bool isHeld = false) =>
        person.Browser.PutAsJsonAsync($"/api/admin/lines/{id}", new { version, line, isHeld });

    private static uint Version(JsonElement line) => line.GetProperty("version").GetUInt32();

    private static string? Text(JsonElement from, string name) => from.GetProperty(name).GetString();

    private static (string?, string?, string?)[] FieldsOf(JsonElement change) =>
        [.. change.GetProperty("changes").EnumerateArray().Select(field =>
            (Text(field, "field"), Text(field, "before"), Text(field, "after")))];
}
