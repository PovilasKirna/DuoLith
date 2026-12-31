using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.RegularExpressions;
using Gandrius.Api.Admin;
using Gandrius.Api.Tests.Accounts;
using Gandrius.Api.Tests.Course;
using Gandrius.Application.Admin;
using Gandrius.Tests.Support;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;

namespace Gandrius.Api.Tests.Admin;

public sealed partial class AdminAccessTests : IClassFixture<ReleasedCourse>, IDisposable
{
    private readonly ReleasedCourse _released;
    private readonly Panel? _panel;

    public AdminAccessTests(ReleasedCourse released)
    {
        _released = released;
        _panel = TestDatabase.IsAvailable ? new Panel(released) : null;
    }

    public void Dispose() => _panel?.Dispose();

    [PostgresFact]
    public async Task AMemberSeesWhatTheyMayDo()
    {
        var editor = await _panel!.NewMemberAsync(Role.Editor, "Jonas");

        using var response = await editor.Browser.GetAsync("/api/admin/me");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("no-store, private", $"{response.Headers.CacheControl}");
        Assert.Equal(
            $$"""{"learner":"{{editor.Learner}}","name":"Jonas","role":"editor","rights":["check-lines","edit-course","decide-answers","see-insights"]}""",
            await response.Content.ReadAsStringAsync());
        Assert.True(await _released.Database.QueryAsync<bool>(
            $"SELECT last_here_at IS NOT NULL FROM admin.members WHERE learner_id = '{editor.Learner}'"));
    }

    [PostgresFact]
    public async Task EveryEndpointSaysWhoMayUseItAndRefusesTheOthers()
    {
        using var nobody = _panel!.NewBrowser();
        var learner = await _panel.NewPersonAsync();
        var editor = await _panel.NewMemberAsync(Role.Editor);
        var endpoints = _panel.Services.GetRequiredService<EndpointDataSource>().Endpoints.OfType<RouteEndpoint>()
            .Where(endpoint => endpoint.RoutePattern.RawText!.TrimStart('/').StartsWith("api/admin", StringComparison.Ordinal))
            .ToList();
        Assert.NotEmpty(endpoints);
        foreach (var endpoint in endpoints)
        {
            var needed = endpoint.Metadata.GetMetadata<Needed>();
            Assert.True(needed is not null, $"{endpoint.RoutePattern.RawText} doesn't say who may use it");
            foreach (var method in endpoint.Metadata.GetRequiredMetadata<HttpMethodMetadata>().HttpMethods)
            {
                Assert.Equal(HttpStatusCode.NotFound, await AskAsync(nobody, method, endpoint));
                Assert.Equal(HttpStatusCode.NotFound, await AskAsync(learner.Browser, method, endpoint));
                var isRefused = needed.Right is { } right && !Rights.Of(Role.Editor).Contains(right);
                Assert.Equal(isRefused, await AskAsync(editor.Browser, method, endpoint) is HttpStatusCode.Forbidden);
            }
        }
    }

    [PostgresFact]
    public async Task AWrongMethodTellsOnlyMembersThatThereIsSomething()
    {
        using var nobody = _panel!.NewBrowser();
        var learner = await _panel.NewPersonAsync();
        var admin = await _panel.NewMemberAsync(Role.Admin);

        foreach (var browser in (HttpClient[])[nobody, learner.Browser])
        {
            using var wrong = await browser.PostAsync("/api/admin/me", content: null);
            using var missing = await browser.GetAsync("/api/admin/something");
            Assert.Equal((HttpStatusCode.NotFound, HttpStatusCode.NotFound), (wrong.StatusCode, missing.StatusCode));
            Assert.Empty(wrong.Content.Headers.Allow);
        }

        using var refused = await admin.Browser.PostAsync("/api/admin/me", content: null);
        Assert.Equal(HttpStatusCode.MethodNotAllowed, refused.StatusCode);
    }

    [PostgresFact]
    public async Task ARoleNeedsAStrongSignInOfTheLastTwelveHours()
    {
        var admin = await _panel!.NewMemberAsync(Role.Admin);
        var early = await _panel.LaterAsync(admin, TimeSpan.FromHours(11.9));
        var late = await _panel.LaterAsync(admin, TimeSpan.FromHours(12.1));
        Assert.Equal(HttpStatusCode.OK, await AskForMeAsync(early));
        Assert.Equal(HttpStatusCode.Forbidden, await AskForMeAsync(late));

        // Whoever reads their emails can get this far.
        await FakeGoogle.SignInAsync(admin.Browser, admin.Google);
        Assert.Equal(HttpStatusCode.Forbidden, await AskForMeAsync(admin.Browser));

        await Panel.SignInAsync(admin);
        Assert.Equal(HttpStatusCode.OK, await AskForMeAsync(admin.Browser));
    }

    [PostgresFact]
    public async Task AnotherSiteCannotRead()
    {
        var admin = await _panel!.NewMemberAsync(Role.Admin);
        admin.Browser.DefaultRequestHeaders.Add("Sec-Fetch-Site", "same-site");

        Assert.Equal(HttpStatusCode.Forbidden, await AskForMeAsync(admin.Browser));
    }

    [PostgresFact]
    public async Task ARoleThatIsTakenAwayEndsAtOnce()
    {
        var admin = await _panel!.NewMemberAsync(Role.Admin);
        await _released.Database.ExecuteAsync(
            $"UPDATE admin.members SET role = NULL WHERE learner_id = '{admin.Learner}'");

        Assert.Equal(HttpStatusCode.NotFound, await AskForMeAsync(admin.Browser));
    }

    [PostgresFact]
    public async Task ACommandMakesAnAdminOnceAndTheHistorySaysSo()
    {
        var ona = await _panel!.NewPersonAsync();

        Assert.Equal(
            (0, "Ona is an admin now. They sign in again with a passkey or a second step, and open /admin." + Environment.NewLine),
            await _released.Api.RunAsync("make-admin", $"{ona.Learner}", "Ona"));
        Assert.Equal(
            (0, "They are an admin already. Nothing has changed." + Environment.NewLine),
            await _released.Api.RunAsync("make-admin", $"{ona.Learner}", "Jonas"));

        Assert.Equal("Ona", await _released.Database.QueryAsync<string>(
            $"SELECT name FROM admin.members WHERE learner_id = '{ona.Learner}'"));
        Assert.Equal(["RoleGiven, by a command, null, {\"role\": \"Admin\"}"], await ReadHistoryAsync(ona.Learner));
    }

    [PostgresFact]
    public async Task ACommandRefusesAGuestAndAnAccountThatCouldNotGetIn()
    {
        using var browser = _panel!.NewBrowser();
        await FakeGoogle.SignInAsync(browser, FakeGoogle.NewPerson());
        var learner = (await browser.GetFromJsonAsync<JsonElement>("/api/account")).GetProperty("learner").GetString()!;

        var (noKey, why) = await _released.Api.RunAsync("make-admin", learner, "Ona");
        var (nobody, _) = await _released.Api.RunAsync("make-admin", $"{Guid.NewGuid()}", "Ona");
        var (noName, _) = await _released.Api.RunAsync("make-admin", learner, " ");

        Assert.Equal((1, 1, 1), (noKey, nobody, noName));
        Assert.StartsWith("They need a passkey or two-step sign-in first.", why, StringComparison.Ordinal);
        Assert.Empty(await ReadHistoryAsync(Guid.Parse(learner)));
    }

    [PostgresFact]
    public async Task ADeletedAccountComesBackWithoutItsRole()
    {
        await _panel!.NewMemberAsync(Role.Admin, "Jonas");
        var admin = await _panel.NewMemberAsync(Role.Admin);
        using var deleted = await admin.Browser.DeleteAsync($"/api/account?learner={admin.Learner}");
        Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);

        await Panel.SignInAsync(admin);

        Assert.Equal(HttpStatusCode.NotFound, await AskForMeAsync(admin.Browser));
        Assert.Equal(
            "RoleTaken, by themselves, {\"role\": \"Admin\"}, null", (await ReadHistoryAsync(admin.Learner))[^1]);
    }

    [PostgresFact]
    public async Task ErasingSomeoneRemovesTheirNameButNotWhatHappened()
    {
        var admin = await _panel!.NewMemberAsync(Role.Admin);

        var (exitCode, output) = await _released.Api.RunAsync("erase", $"{admin.Learner}");

        Assert.True(exitCode == 0, output);
        Assert.Equal(0, await _released.Database.QueryAsync<long>(
            $"SELECT count(*) FROM admin.members WHERE learner_id = '{admin.Learner}'"));
        Assert.Equal(2, (await ReadHistoryAsync(admin.Learner)).Length);
    }

    [PostgresFact]
    public async Task TheHistoryOnlyGrows()
    {
        await _panel!.NewMemberAsync(Role.Admin);
        foreach (var sql in (string[])["UPDATE admin.changes SET subject = ''", "DELETE FROM admin.changes", "TRUNCATE admin.changes"])
        {
            await Assert.ThrowsAsync<PostgresException>(() => _released.Database.ExecuteAsync(sql));
        }
    }

    private async Task<string[]> ReadHistoryAsync(Guid subject) =>
        await _released.Database.QueryAsync<string[]>(
            $"""
            SELECT coalesce(array_agg(concat_ws(', ', kind,
                CASE WHEN by IS NULL THEN 'by a command' WHEN by::text = subject THEN 'by themselves' ELSE 'by someone else' END,
                coalesce(before::text, 'null'), coalesce(after::text, 'null')) ORDER BY id), ARRAY[]::text[])
            FROM admin.changes WHERE subject = '{subject}'
            """);

    private static async Task<HttpStatusCode> AskForMeAsync(HttpClient browser)
    {
        using var response = await browser.GetAsync("/api/admin/me");
        return response.StatusCode;
    }

    private static async Task<HttpStatusCode> AskAsync(HttpClient browser, string method, RouteEndpoint endpoint)
    {
        var path = Parameter().Replace(
            endpoint.RoutePattern.RawText!, name => name.Value.EndsWith(":int}", StringComparison.Ordinal) ? "0" : $"{Guid.Empty}");
        using var request = new HttpRequestMessage(new HttpMethod(method), $"/{path.TrimStart('/')}");
        using var response = await browser.SendAsync(request);
        return response.StatusCode;
    }

    [GeneratedRegex(@"\{[^}]+\}")]
    private static partial Regex Parameter();
}
