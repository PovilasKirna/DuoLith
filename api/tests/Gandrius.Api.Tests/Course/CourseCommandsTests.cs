using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Gandrius.Api.Course;
using Gandrius.Application.Course;
using Gandrius.Infrastructure.Course.Import;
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
    public async Task ComparesTheFilesWithTheSourceOfAVersion()
    {
        var file = Path.GetTempFileName();
        var source = ReleaseSource.OfFiles(CourseFiles.Read(RealCourse.Root), live: null);
        await File.WriteAllTextAsync(file, CourseJson.Write(source));
        var (same, _) = await Api.RunAsync("compare", RealCourse.Root, file);
        await File.WriteAllTextAsync(file, CourseJson.Write(source with { Lines = [.. source.Lines.Skip(1)] }));
        var (other, output) = await Api.RunAsync("compare", RealCourse.Root, file);
        await File.WriteAllTextAsync(file, "no JSON");
        var (broken, _) = await Api.RunAsync("compare", RealCourse.Root, file);
        File.Delete(file);

        Assert.Equal((0, 1, 1), (same, other, broken));
        Assert.Contains("isn't the same", output, StringComparison.Ordinal);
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

        var lines = CourseFiles.Read(RealCourse.Root).Lines.Count;
        await AssertRunsAsync($"{lines} lines in 85 topics. Added {7 + 85 + lines + 1}, changed 0, removed 0.", "import", RealCourse.Root);
        await AssertRunsAsync($"{lines} lines in 85 topics. Added 0, changed 0, removed 0.", "import", RealCourse.Root);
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
    public async Task EachDeploymentReleasesTheCourseItImported()
    {
        // The same course with one line in another wording, as in a second commit.
        var other = Directory.CreateTempSubdirectory("gandrius-").FullName;
        try
        {
            CopyCourse(other);
            var file = Directory.EnumerateFiles(Path.Combine(other, "course"), "*.yaml", SearchOption.AllDirectories)
                .First(path => File.ReadAllText(path).Contains("Id: w-kate\n", StringComparison.Ordinal));
            var text = await File.ReadAllTextAsync(file);
            Assert.Contains("cat", text, StringComparison.Ordinal);
            await File.WriteAllTextAsync(file, text.Replace("cat", "kitty", StringComparison.Ordinal));

            var results = await Task.WhenAll(
                Enumerable.Range(0, 6).Select(i => Api.RunAsync("deploy", i % 2 == 0 ? RealCourse.Root : other)));

            Assert.All(results, result => Assert.Equal(0, result.ExitCode));

            // Taking turns, a deployment either changes the draft and releases it, or finds its own course live already.
            Assert.All(results, result => Assert.Equal(
                result.Output.Contains("Added 0, changed 0, removed 0.", StringComparison.Ordinal),
                result.Output.Contains("Nothing has changed.", StringComparison.Ordinal)));
        }
        finally
        {
            Directory.Delete(other, recursive: true);
        }
    }

    [PostgresFact]
    public async Task OnceTheCourseIsEditedInThePanelADeploymentLeavesItAlone()
    {
        const string rewriteCat =
            """UPDATE course.lines SET content = jsonb_set(content, '{translation}', '"kitty"') WHERE id = 'w-kate'""";
        await Api.RunAsync("deploy", RealCourse.Root);
        await _database.ExecuteAsync(rewriteCat);
        await Api.RunAsync("release");
        var (exitCode, output) = await Api.RunAsync("edit-in-panel", RealCourse.Root);
        Assert.Equal(1, exitCode);
        Assert.Contains("isn't the same", output, StringComparison.Ordinal);

        await Api.RunAsync("deploy", RealCourse.Root);
        await AssertRunsAsync(
            "From now on, the course is edited in the admin panel. Deployments leave it alone.", "edit-in-panel", RealCourse.Root);
        await _database.ExecuteAsync(rewriteCat);

        Assert.Equal(
            (1, "The course is edited in the admin panel. Nothing was imported." + Environment.NewLine),
            await Api.RunAsync("import", RealCourse.Root));
        (exitCode, output) = await Api.RunAsync("deploy", RealCourse.Root);
        Assert.Equal(0, exitCode);
        Assert.EndsWith("Nothing has changed. Version 3 stays live." + Environment.NewLine, output, StringComparison.Ordinal);
        await AssertRunsAsync("Version 4 is live.", "release");
    }

    [PostgresFact]
    public async Task ADeploymentWithoutACourseReleasesNothing()
    {
        var (exitCode, output) = await Api.RunAsync("deploy", "nowhere");

        Assert.Equal(1, exitCode);
        Assert.EndsWith("Nothing was imported." + Environment.NewLine, output, StringComparison.Ordinal);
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

    private static void CopyCourse(string target)
    {
        foreach (var folder in new[] { "course", "rules" })
        {
            var source = Path.Combine(RealCourse.Root, folder);
            foreach (var file in Directory.EnumerateFiles(source, "*", SearchOption.AllDirectories))
            {
                var copy = Path.Combine(target, folder, Path.GetRelativePath(source, file));
                Directory.CreateDirectory(Path.GetDirectoryName(copy)!);
                File.Copy(file, copy);
            }
        }
    }

    private async Task AssertRunsAsync(string expected, params string[] command) =>
        Assert.Equal((0, expected + Environment.NewLine), await Api.RunAsync(command));

    private static async Task<int> LiveVersionAsync(HttpClient client) =>
        (await client.GetFromJsonAsync<JsonElement>("/api/course")).GetProperty("version").GetInt32();
}
