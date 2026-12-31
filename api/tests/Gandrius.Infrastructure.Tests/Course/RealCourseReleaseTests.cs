using System.Text.Json;
using Gandrius.Application.Course;
using Gandrius.Domain.Course;
using Gandrius.Infrastructure.Course.Import;
using Gandrius.Tests.Support;

namespace Gandrius.Infrastructure.Tests.Course;

public sealed class RealCourseReleaseTests : DatabaseTest
{
    /// <summary>drills.json holds what the JavaScript rules made of the same course.</summary>
    [PostgresFact]
    public async Task AReleaseHasTheSameDrillsAsTheJavaScriptBuild()
    {
        var import = await RunAsync<ImportCourse, ImportResult>(
            course => course.ExecuteAsync(CourseFiles.Read(RealCourse.Root), default));
        Assert.Empty(import.Problems);
        Assert.Equal(
            new CourseReleased(1), await RunAsync<ReleaseCourse, ReleaseResult>(release => release.ExecuteAsync(default)));

        var release = await RunAsync<IReleaseStore, Release?>(releases => releases.FindAsync(1, default));
        var drills = release!.Course.Lines.ToDictionary(line => line.Id, line => line.Content as WrittenDrill);
        var golden = JsonSerializer.Deserialize<GoldenDrill[]>(
            await File.ReadAllTextAsync(Path.Combine(
                RealCourse.Root, "api", "tests", "Gandrius.Domain.Tests", "Grammar", "Golden", "drills.json")),
            JsonSerializerOptions.Web)!;
        Assert.Equal(392, golden.Length);
        Assert.Equal(golden.Select(drill => (drill.Id, drill.Text, drill.Options, drill.Tip)), golden.Select(expected =>
        {
            var drill = drills[expected.Id]!;
            return (expected.Id, drill.Text, Join(drill.Options), drill.Tip);
        }));

        // Learners see how each case is doing, so a drill that asks for one has to say so.
        Assert.All(
            release.Course.Lines.Where(line => line.Content is WrittenDrill drill
                && drill.FindAnswer()?.Name?.Split(' ')[0] is "genitive" or "dative" or "accusative" or "instrumental" or "locative"),
            line => Assert.NotNull(line.Aim));
    }

    // The file has the options as one text. Ours are joined to compare them, because a name can have a comma in it.
    private static string Join(IEnumerable<DrillOption> options) =>
        string.Join(", ", options.Select(option => $"{option.Text} = {option.Name}"));

    private sealed record GoldenDrill(string Id, string Text, string Options, string Tip);
}
