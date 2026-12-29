using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Gandrius.Tests.Support;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Gandrius.Api.Tests.Course;

/// <summary>What happens in the image, which has the course files with it and starts on whatever database it's given.</summary>
public sealed class CourseSetupTests : IAsyncLifetime
{
    private readonly TestDatabase _database = new();

    public Task InitializeAsync() => _database.InitializeAsync();

    public Task DisposeAsync() => _database.DisposeAsync();

    [PostgresFact]
    public async Task TheFirstRequestsFillAnEmptyDatabase()
    {
        await using var api = new CourseApi(_database.Url);
        await using var deployed = Deploy(api, "first");
        using var client = deployed.CreateClient();

        var answers = await Task.WhenAll(Enumerable.Range(0, 5).Select(_ => client.GetFromJsonAsync<JsonElement>("/api/course")));

        Assert.All(answers, course => Assert.Equal(1, course.GetProperty("version").GetInt32()));
        Assert.Equal(1046, await _database.QueryAsync<long>("SELECT count(*) FROM course.lines"));
    }

    [PostgresFact]
    public async Task ARestartLeavesTheDraftAloneAndTheNextDeploymentReplacesIt()
    {
        await using var api = new CourseApi(_database.Url);
        await AskForCourseAsync(api, "first");
        await _database.ExecuteAsync("UPDATE course.levels SET name = 'Edited' WHERE number = 1");

        await AskForCourseAsync(api, "first");
        Assert.Equal("Edited", await _database.QueryAsync<string>("SELECT name FROM course.levels WHERE number = 1"));

        await AskForCourseAsync(api, "second");
        Assert.NotEqual("Edited", await _database.QueryAsync<string>("SELECT name FROM course.levels WHERE number = 1"));
    }

    [PostgresFact]
    public async Task AFailureIsReportedAndTriedAgain()
    {
        await using var api = new CourseApi(_database.Url);
        await using var deployed = api.WithWebHostBuilder(host => host.UseSetting("COURSE_FOLDER", "nowhere"));
        using var client = deployed.CreateClient();

        Assert.Equal(HttpStatusCode.InternalServerError, (await client.GetAsync("/api/course")).StatusCode);
        Assert.Equal(HttpStatusCode.InternalServerError, (await client.GetAsync("/api/course")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/health")).StatusCode);
    }

    private static WebApplicationFactory<Program> Deploy(CourseApi api, string commit) =>
        api.WithWebHostBuilder(host => host
            .UseSetting("COURSE_FOLDER", RealCourse.Root)
            .UseSetting("VERCEL_GIT_COMMIT_SHA", commit));

    private static async Task AskForCourseAsync(CourseApi api, string commit)
    {
        await using var deployed = Deploy(api, commit);
        using var client = deployed.CreateClient();
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/course")).StatusCode);
    }
}
