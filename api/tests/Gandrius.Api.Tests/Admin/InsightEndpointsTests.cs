using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Gandrius.Application.Admin;
using Gandrius.Tests.Support;
using ReleasedCourse = Gandrius.Api.Tests.Course.ReleasedCourse;

namespace Gandrius.Api.Tests.Admin;

public sealed class InsightEndpointsTests(ReleasedCourse released) : IClassFixture<ReleasedCourse>, IDisposable
{
    private readonly Panel? _panel = TestDatabase.IsAvailable ? new Panel(released) : null;

    public void Dispose() => _panel?.Dispose();

    [PostgresFact]
    public async Task AnEditorSeesWeeksAndHardLines()
    {
        var ona = await _panel!.NewMemberAsync(Role.Editor, "Ona");
        await released.Database.ExecuteAsync(
            $"""
            INSERT INTO progress.answers (learner_id, event_id, position, item_id, is_right, is_practice, is_repeat, answered_at, exercise, given)
            SELECT '{(await _panel.NewPersonAsync()).Learner}', gen_random_uuid(), 0, '1p-kur-knyga', number <= 5, false, false, now(), 'typing', 'Kur knyga'
            FROM generate_series(1, 11) AS number
            """);

        var weeks = await ona.Browser.GetFromJsonAsync<JsonElement[]>("/api/admin/insights/weeks");
        Assert.Equal(9, weeks!.Length);
        Assert.Equal((1, 45), (weeks[^1].GetProperty("learners").GetInt32(), weeks[^1].GetProperty("percentRight").GetInt32()));
        Assert.Equal(JsonValueKind.Null, weeks[0].GetProperty("percentRight").ValueKind);

        var line = Assert.Single((await ona.Browser.GetFromJsonAsync<JsonElement[]>("/api/admin/insights/lines?weeks=0"))!);
        Assert.Equal(
            ("Kur mano knyga?", "typing", 11, 45),
            (line.GetProperty("lt").GetString(), line.GetProperty("exercise").GetString(),
                line.GetProperty("firstTries").GetInt32(), line.GetProperty("percentRight").GetInt32()));

        var together = Assert.Single((await ona.Browser.GetFromJsonAsync<JsonElement[]>("/api/admin/insights/first-tries"))!);
        Assert.Equal(("1p-kur-knyga", 45), (together.GetProperty("id").GetString(), together.GetProperty("percentRight").GetInt32()));

        using var refused = await ona.Browser.GetAsync("/api/admin/insights/lines?weeks=-1");
        Assert.Equal(HttpStatusCode.BadRequest, refused.StatusCode);
    }
}
