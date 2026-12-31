using System.Globalization;
using System.Text.Json;
using Gandrius.Api.Accounts;
using Gandrius.Api.Admin;
using Gandrius.Application.Course;
using Gandrius.Application.Recordings;
using Gandrius.Domain.Course;
using Gandrius.Infrastructure.Course.Import;
using Gandrius.Infrastructure.Database;
using Gandrius.Infrastructure.Recordings;

namespace Gandrius.Api.Course;

/// <summary>
/// What a deployment or a developer runs instead of the website, as in "Gandrius.Api migrate". Each command can be
/// repeated, and also run twice at the same time.
/// </summary>
internal static class CourseCommands
{
    private const string Usage = """
        Commands:
          deploy <folder>     migrate, import, import-recordings and release, while other deployments wait
          migrate             bring the database up to date
          import <folder>     make the draft equal to the course in <folder>/course and <folder>/rules
          import-recordings <folder>
                              give each text without a recording the one in <folder>/course/recordings.yaml
          release             check the draft and make it the live version
          compare <folder> <file>
                              whether the course in <folder> is the same as the source of a version, saved as <file>
          make-live <number>  go back to an earlier version, or forward again
          find <address>      the learners whose account has this email address
          erase <learner id>  remove a learner with everything about them, for good
          make-admin <learner id> <name>
                              let them into the admin panel, where the others see this name
        """;

    /// <summary>A first argument that isn't an option is a command. Without one, the API starts.</summary>
    public static bool IsCommand(string[] args) => args is [var first, ..] && !first.StartsWith('-');

    /// <summary>Runs the command and returns the exit code.</summary>
    public static async Task<int> RunAsync(IServiceProvider services, string[] args, TextWriter output)
    {
        await using var scope = services.CreateAsyncScope();
        return args switch
        {
            ["deploy", var folder] => await DeployAsync(scope.ServiceProvider, folder, output),
            ["migrate"] => await MigrateAsync(scope.ServiceProvider, output),
            ["import", var folder] => await ImportAsync(scope.ServiceProvider, folder, output),
            ["import-recordings", var folder] => await ImportRecordingsAsync(scope.ServiceProvider, folder, output),
            ["release"] => await ReleaseAsync(scope.ServiceProvider, output),
            ["compare", var folder, var file] => await CompareAsync(folder, file, output),
            ["make-live", var number] when int.TryParse(number, CultureInfo.InvariantCulture, out var parsed) =>
                await MakeLiveAsync(scope.ServiceProvider, parsed, output),
            ["find", var address] => await EraseCommands.FindAsync(scope.ServiceProvider, address, output),
            ["erase", var id] when Guid.TryParse(id, out var learner) =>
                await EraseCommands.EraseAsync(scope.ServiceProvider, learner, output),
            ["make-admin", var id, var name] when Guid.TryParse(id, out var learner) =>
                await MemberCommands.MakeAdminAsync(scope.ServiceProvider, learner, name, output),
            _ => await FailAsync(output, Usage),
        };
    }

    private static Task<int> DeployAsync(IServiceProvider services, string folder, TextWriter output) =>
        services.GetRequiredService<DeploymentTurn>().RunAsync(
            async () =>
            {
                var exitCode = await MigrateAsync(services, output);
                exitCode = exitCode == 0 ? await ImportAsync(services, folder, output) : exitCode;
                exitCode = exitCode == 0 ? await ImportRecordingsAsync(services, folder, output) : exitCode;
                return exitCode == 0 ? await ReleaseAsync(services, output) : exitCode;
            },
            CancellationToken.None);

    private static async Task<int> MigrateAsync(IServiceProvider services, TextWriter output)
    {
        await services.GetRequiredService<DatabaseMigrator>().MigrateAsync(CancellationToken.None);
        await output.WriteLineAsync("The database is up to date.");
        return 0;
    }

    private static async Task<int> ImportAsync(IServiceProvider services, string folder, TextWriter output)
    {
        CourseDraft course;
        try
        {
            course = CourseFiles.Read(folder);
        }
        catch (Exception problem) when (problem is InvalidDataException or IOException)
        {
            return await FailAsync(output, problem.Message, "Nothing was imported.");
        }

        var result = await services.GetRequiredService<ImportCourse>().ExecuteAsync(course, CancellationToken.None);
        if (result.Changes is not { } changes)
        {
            return await FailAsync(output, [.. result.Problems, "Nothing was imported."]);
        }

        await output.WriteLineAsync(
            $"{course.Lines.Count} lines in {course.Topics.Count} topics. "
            + $"Added {changes.Added}, changed {changes.Changed}, removed {changes.Removed}.");
        return 0;
    }

    private static async Task<int> CompareAsync(string folder, string file, TextWriter output)
    {
        try
        {
            var source = CourseJson.Read<ReleaseSource>(await File.ReadAllTextAsync(file));
            if (!ReleaseSource.Of(CourseFiles.Read(folder)).IsSameAs(source))
            {
                return await FailAsync(output, $"The course in {folder} isn't the same as {file}.");
            }

            await output.WriteLineAsync($"{source.Lines.Count} lines in {source.Topics.Count} topics, all the same.");
            return 0;
        }
        catch (Exception problem) when (problem is InvalidDataException or IOException or JsonException)
        {
            return await FailAsync(output, problem.Message);
        }
    }

    private static async Task<int> ImportRecordingsAsync(IServiceProvider services, string folder, TextWriter output)
    {
        try
        {
            var result = await services.GetRequiredService<ImportRecordings>().ExecuteAsync(
                RecordingList.Read(folder),
                recording => RecordingList.FindSound(folder, recording),
                CancellationToken.None);
            await output.WriteLineAsync($"Added {result.Added} recordings. The store needed {result.Saved} of them.");
            return 0;
        }
        catch (Exception problem) when (problem is InvalidDataException or IOException
            or RecordingNotSavedException or RecordingsNotListedException)
        {
            return await FailAsync(output, problem.Message, "No recording was added.");
        }
    }

    private static async Task<int> ReleaseAsync(IServiceProvider services, TextWriter output)
    {
        switch (await services.GetRequiredService<ReleaseCourse>().ExecuteAsync(CancellationToken.None))
        {
            case CourseReleased released:
                await output.WriteLineAsync($"Version {released.Number} is live.");
                return 0;
            case CourseUnchanged unchanged:
                await output.WriteLineAsync($"Nothing has changed. Version {unchanged.Number} stays live.");
                return 0;
            case CourseRefused refused:
                return await FailAsync(output, [.. refused.Problems, "Nothing was released."]);
            case CourseNotAsSeen:
                return await FailAsync(output, "The draft changed at the same time. Nothing was released.");
            default:
                throw new InvalidOperationException("Unknown release result");
        }
    }

    private static async Task<int> MakeLiveAsync(IServiceProvider services, int number, TextWriter output)
    {
        if (!await services.GetRequiredService<MakeReleaseLive>().ExecuteAsync(number, by: null, CancellationToken.None))
        {
            return await FailAsync(output, $"There is no version {number}.");
        }

        await output.WriteLineAsync($"Version {number} is live.");
        return 0;
    }

    private static async Task<int> FailAsync(TextWriter output, params object[] lines)
    {
        await output.WriteLineAsync(string.Join(Environment.NewLine, lines));
        return 1;
    }
}
