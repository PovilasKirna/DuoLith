using Gandrius.Tests.Support;

namespace Gandrius.Api.Tests.Course;

/// <summary>A database with the whole real course as version 1, and the API on it.</summary>
public sealed class ReleasedCourse : IAsyncLifetime
{
    private readonly TestDatabase _database = new();
    private CourseApi? _api;

    public CourseApi Api => _api ?? throw new InvalidOperationException("There is no database");

    public TestDatabase Database => _database;

    /// <summary>The API as it is just after it started, with nothing in memory.</summary>
    public CourseApi StartAnother() => new(_database.Url);

    public async Task InitializeAsync()
    {
        await _database.InitializeAsync();
        if (!TestDatabase.IsAvailable)
        {
            return;
        }

        _api = StartAnother();
        foreach (var command in (string[][])[["migrate"], ["import", RealCourse.Root], ["release"]])
        {
            var (exitCode, output) = await _api.RunAsync(command);
            Assert.True(exitCode == 0, output);
        }
    }

    public async Task DisposeAsync()
    {
        if (_api is not null)
        {
            await _api.DisposeAsync();
        }

        await _database.DisposeAsync();
    }
}
