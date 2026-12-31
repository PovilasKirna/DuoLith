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

public sealed class AnswerEndpointsTests(ReleasedCourse released) : IClassFixture<ReleasedCourse>, IDisposable
{
    private const string Line = "1p-kur-knyga";
    private readonly Panel? _panel = TestDatabase.IsAvailable ? new Panel(released) : null;

    public void Dispose() => _panel?.Dispose();

    [PostgresFact]
    public async Task AnAnswerIsShownDecidedAndGone()
    {
        var ona = await _panel!.NewMemberAsync(Role.Editor, "Ona");
        for (var i = 0; i < 3; i++)
        {
            await AnswerAsync((await _panel.NewPersonAsync()).Learner, "Kur ta knyga");
        }

        var answers = await ReadAsync(ona);
        var answer = Assert.Single(answers.GetProperty("toDecide").EnumerateArray());
        Assert.Equal("until-deployment", answers.GetProperty("editing").GetString());
        Assert.Equal(("Kur ta knyga", 3), (answer.GetProperty("given").GetString(), answer.GetProperty("people").GetInt32()));
        Assert.Equal((Line, "Where is my book?"), (Text(answer, "id"), Text(answer, "en")));

        Assert.Equal(HttpStatusCode.NoContent, await DecideAsync(ona, "Kur ta knyga", isAccepted: true));

        answers = await ReadAsync(ona);
        Assert.Empty(answers.GetProperty("toDecide").EnumerateArray());
        var decided = Assert.Single(
            answers.GetProperty("decided").EnumerateArray(), each => each.GetProperty("given").GetString() == "Kur ta knyga");
        Assert.Equal((true, "Ona"), (decided.GetProperty("isAccepted").GetBoolean(), decided.GetProperty("by").GetString()));
        Assert.Equal(HttpStatusCode.Conflict, await DecideAsync(ona, "Kur ta knyga", isAccepted: false));
    }

    [PostgresFact]
    public async Task WhatIsNoAnswerIsRefused()
    {
        var ona = await _panel!.NewMemberAsync(Role.Editor);

        Assert.Equal(HttpStatusCode.BadRequest, await DecideAsync(ona, "...", isAccepted: true));
        Assert.Equal(HttpStatusCode.BadRequest, await DecideAsync(ona, "a\0", isAccepted: true));
        Assert.Equal(HttpStatusCode.BadRequest, await DecideAsync(ona, new string('a', 201), isAccepted: true));
        Assert.Equal(HttpStatusCode.NotFound, await DecideAsync(ona, "katinas", isAccepted: true, line: "w-kate"));
    }

    [PostgresFact]
    public async Task WhereTheCourseComesFromGitNothingIsAccepted()
    {
        using var online = new Panel(released, services => services.AddScoped(provider => new CourseEditing(
            provider.GetRequiredService<ICourseEditor>(),
            new ConfigurationBuilder().Build(),
            new HostingEnvironment { EnvironmentName = "Production" })));
        var ona = await online.NewMemberAsync(Role.Admin);

        Assert.Equal(HttpStatusCode.Conflict, await DecideAsync(ona, "Kur knygos", isAccepted: true));
        Assert.Equal(HttpStatusCode.NoContent, await DecideAsync(ona, "Kur knygos", isAccepted: false));
    }

    private Task AnswerAsync(Guid learner, string given) => released.Database.ExecuteAsync(
        $"""
        INSERT INTO progress.answers (learner_id, event_id, position, item_id, is_right, is_practice, is_repeat, answered_at, exercise, given)
        VALUES ('{learner}', gen_random_uuid(), 0, '{Line}', false, false, false, now(), 'typing', '{given}')
        """);

    private static Task<JsonElement> ReadAsync(Panel.Person person) =>
        person.Browser.GetFromJsonAsync<JsonElement>("/api/admin/answers");

    private async Task<HttpStatusCode> DecideAsync(
        Panel.Person person, string given, bool isAccepted, string line = Line)
    {
        var version = await released.Database.QueryAsync<long>(
            $"SELECT coalesce(max(xmin::text::bigint), 0) FROM course.lines WHERE id = '{line}'");
        using var answer = await person.Browser.PostAsJsonAsync(
            "/api/admin/answers/decisions", new { lineId = line, version, given, isAccepted });
        return answer.StatusCode;
    }

    private static string? Text(JsonElement answer, string name) =>
        answer.GetProperty("line").GetProperty(name).GetString();
}
