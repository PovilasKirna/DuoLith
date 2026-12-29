using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Gandrius.Api.Course;
using Gandrius.Tests.Support;

namespace Gandrius.Api.Tests.Course;

public sealed class CourseCommandsTests : IAsyncLifetime
{
    private readonly TestDatabase _database = new();
    private CourseApi? _api;

    private CourseApi Api => _api ??= new CourseApi(_database.Url);

    public Task InitializeAsync() => _database.InitializeAsync();

    public async Task DisposeAsync()
    {
        if (_api is not null)
        {
            await _api.DisposeAsync();
        }

        await _database.DisposeAsync();
    }

    [Theory]
    [InlineData(true, "migrate")]
    [InlineData(true, "imprt", "folder")]
    [InlineData(false)]
    [InlineData(false, "--urls=http://localhost:5000")]
    public void AnArgumentThatIsNotAnOptionIsACommand(bool expected, params string[] args) =>
        Assert.Equal(expected, CourseCommands.IsCommand(args));

    [PostgresFact]
    public async Task AnUnknownCommandExplainsTheOthers()
    {
        var (exitCode, output) = await Api.RunAsync("imprt", RealCourse.Root);

        Assert.Equal(1, exitCode);
        Assert.Contains("import <folder>", output, StringComparison.Ordinal);
    }

    [PostgresFact]
    public async Task ImportingFromTheWrongFolderSaysWhatIsMissing()
    {
        var (exitCode, output) = await Api.RunAsync("import", "nowhere");

        Assert.Equal(1, exitCode);
        Assert.Contains("nowhere", output, StringComparison.Ordinal);
        Assert.EndsWith("Nothing was imported." + Environment.NewLine, output, StringComparison.Ordinal);
    }

    [PostgresFact]
    public async Task ReleasesOnceAndGoesBackOnlyToWhatExists()
    {
        await AssertRunsAsync("The database is up to date.", "migrate");
        using var client = Api.CreateClient();
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/api/course")).StatusCode);

        await AssertRunsAsync("1046 lines in 85 topics. Added 1139, changed 0, removed 0.", "import", RealCourse.Root);
        await AssertRunsAsync("1046 lines in 85 topics. Added 0, changed 0, removed 0.", "import", RealCourse.Root);
        await AssertRunsAsync("Version 1 is live.", "release");
        await AssertRunsAsync("Nothing has changed. Version 1 stays live.", "release");
        Assert.Equal((1, "There is no version 2." + Environment.NewLine), await Api.RunAsync("make-live", "2"));

        await _database.ExecuteAsync("""UPDATE course.lines SET content = jsonb_set(content, '{translation}', '"kitty"') WHERE id = 'w-kate'""");
        await AssertRunsAsync("Version 2 is live.", "release");
        Assert.Equal(2, await LiveVersionAsync(client));
        await AssertRunsAsync("Version 1 is live.", "make-live", "1");
        Assert.Equal(1, await LiveVersionAsync(client));
    }

    [PostgresFact]
    public async Task ARefusedReleaseNamesTheLineAndTheProblem()
    {
        await Api.RunAsync("migrate");
        await Api.RunAsync("import", RealCourse.Root);
        await _database.ExecuteAsync("""UPDATE course.lines SET content = jsonb_set(content, '{rule}', '"su"') WHERE id = '1d-ant-stalo'""");

        var (exitCode, output) = await Api.RunAsync("release");

        Assert.Equal(1, exitCode);
        Assert.Equal(
            ["1d-ant-stalo: su takes the ins, the frame says gen", "Nothing was released."],
            output.Split(Environment.NewLine, StringSplitOptions.RemoveEmptyEntries));
    }

    private async Task AssertRunsAsync(string expected, params string[] command) =>
        Assert.Equal((0, expected + Environment.NewLine), await Api.RunAsync(command));

    private static async Task<int> LiveVersionAsync(HttpClient client) =>
        (await client.GetFromJsonAsync<JsonElement>("/api/course")).GetProperty("version").GetInt32();
}
