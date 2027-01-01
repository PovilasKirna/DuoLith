using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Gandrius.Api.Tests.Course;
using Gandrius.Application.Admin;
using Gandrius.Application.Progress;
using Gandrius.Tests.Support;
using Microsoft.Extensions.DependencyInjection;

namespace Gandrius.Api.Tests.Admin;

public sealed class KeyEndpointsTests : IClassFixture<ReleasedCourse>, IDisposable
{
    private readonly ReleasedCourse _released;
    private readonly Panel? _panel;

    // Each test has addresses of its own, because they share a database.
    private readonly string _domain = $"{Guid.NewGuid():N}.example.com";

    public KeyEndpointsTests(ReleasedCourse released)
    {
        _released = released;
        _panel = TestDatabase.IsAvailable ? new Panel(released) : null;
    }

    public void Dispose() => _panel?.Dispose();

    [PostgresFact]
    public async Task AnAdminMakesAKeyThatWorksInTheirName()
    {
        var ona = await NewMemberAsync(Role.Admin, "Ona");

        var (id, secret) = await MakeAsync(ona, " My Claude ");

        var holder = await UseAsync(secret);
        Assert.Equal((id, ona.Learner, "Ona"), (holder!.KeyId, holder.Member.LearnerId, holder.Member.Name.Value));
        var key = Assert.Single(await ListAsync(ona), key => key.GetProperty("id").GetGuid() == id);
        Assert.Equal(("My Claude", "Ona"), (key.GetProperty("name").GetString(), key.GetProperty("owner").GetString()));
        Assert.Equal(
            TimeSpan.FromDays(90),
            key.GetProperty("endsAt").GetDateTimeOffset() - key.GetProperty("madeAt").GetDateTimeOffset());
        Assert.Equal(JsonValueKind.String, key.GetProperty("lastUsedAt").ValueKind);
    }

    [PostgresFact]
    public async Task OnlyTheHashIsKeptAndTheListDoesNotHaveIt()
    {
        var ona = await NewMemberAsync(Role.Admin, "Ona");

        var (id, secret) = await MakeAsync(ona);

        Assert.True(ClaudeKey.TryRead(secret, out var key));
        var row = await _released.Database.QueryAsync<string>($"SELECT row_to_json(keys)::text FROM admin.keys WHERE id = '{id}'");
        Assert.Contains(Convert.ToHexStringLower(key.Hash), row, StringComparison.Ordinal);
        Assert.DoesNotContain(secret[ClaudeKey.Prefix.Length..], row, StringComparison.Ordinal);
        var list = await ona.Browser.GetStringAsync("/api/admin/keys");
        Assert.DoesNotContain(secret, list, StringComparison.Ordinal);
        Assert.DoesNotContain("hash", list, StringComparison.Ordinal);
    }

    [PostgresFact]
    public async Task AnyAdminEndsAKeyAtOnce()
    {
        var ona = await NewMemberAsync(Role.Admin, "Ona");
        var jonas = await NewMemberAsync(Role.Admin, "Jonas");
        var (id, secret) = await MakeAsync(ona);

        foreach (var _ in (int[])[1, 2])
        {
            using var ended = await jonas.Browser.DeleteAsync($"/api/admin/keys/{id}");
            Assert.Equal(HttpStatusCode.NoContent, ended.StatusCode);
        }

        await AssertIsOverAsync(jonas, id, secret);
    }

    [PostgresFact]
    public async Task AKeyEndsAfterNinetyDays()
    {
        var ona = await NewMemberAsync(Role.Admin, "Ona");
        var (_, secret) = await MakeAsync(ona);

        Assert.NotNull(await UseAsync(secret, TimeSpan.FromDays(89.9)));
        Assert.Null(await UseAsync(secret, TimeSpan.FromDays(90.1)));
    }

    [PostgresFact]
    public async Task AKeyEndsWhenItsOwnerLosesTheRoleAndDoesNotComeBackWithIt()
    {
        var ona = await NewMemberAsync(Role.Admin, "Ona");
        var jonas = await NewMemberAsync(Role.Admin, "Jonas");
        var (id, secret) = await MakeAsync(jonas);

        await GiveAsync(ona, jonas, "editor");
        await AssertIsOverAsync(ona, id, secret);
        await GiveAsync(ona, jonas, "admin");
        await AssertIsOverAsync(ona, id, secret);

        // The same role again changes nothing, and neither does another name.
        (_, secret) = await MakeAsync(jonas);
        await GiveAsync(ona, jonas, "admin");
        Assert.NotNull(await UseAsync(secret));

        using var taken = await ona.Browser.DeleteAsync($"/api/admin/people/{jonas.Learner}");
        Assert.Equal(HttpStatusCode.OK, taken.StatusCode);
        Assert.Null(await UseAsync(secret));
    }

    [PostgresFact]
    public async Task AKeyEndsAlsoWhenTheRoleChangesWereAskedForBeforeItWasMade()
    {
        var ona = await NewMemberAsync(Role.Admin, "Ona");
        var jonas = await NewMemberAsync(Role.Admin, "Jonas");
        var before = DateTimeOffset.UtcNow;
        var (id, secret) = await MakeAsync(jonas);

        // Both waited for another change of roles, so they're saved after the key, with a time from before it.
        foreach (var role in (Role[])[Role.Editor, Role.Admin])
        {
            await using var scope = _panel!.Services.CreateAsyncScope();
            var change = await scope.ServiceProvider.GetRequiredService<IPeopleStore>().GiveRoleAsync(
                ona.Learner, jonas.Learner, NameOf("Jonas"), role, before, CancellationToken.None);
            Assert.Equal(RoleOutcome.Done, change.Outcome);
        }

        await AssertIsOverAsync(ona, id, secret);
    }

    [PostgresFact]
    public async Task AKeyEndsAlsoWhenTheVersionFromBeforeKeysChangesTheRole()
    {
        var ona = await NewMemberAsync(Role.Admin, "Ona");
        var jonas = await NewMemberAsync(Role.Admin, "Jonas");
        var (id, secret) = await MakeAsync(jonas);

        // It still runs during a deployment, and knows nothing of keys.
        foreach (var role in (Role[])[Role.Editor, Role.Admin])
        {
            await _released.Database.ExecuteAsync(
                $"UPDATE admin.members SET role = '{role}', since = clock_timestamp() WHERE learner_id = '{jonas.Learner}'");
        }

        await AssertIsOverAsync(ona, id, secret);
    }

    [PostgresFact]
    public async Task WhoeverIsNoLongerAnAdminGetsNoKey()
    {
        var jonas = await NewMemberAsync(Role.Editor, "Jonas");

        // As when the role went between the look at it and the key.
        Assert.Null(await AddKeyAsync(jonas, DateTimeOffset.UtcNow));
        Assert.Equal(0, await CountKeysAsync(jonas));
    }

    [PostgresFact]
    public async Task WhoeverLostTheRoleAndGotItBackMeanwhileGetsNoKeyThatNeverWorks()
    {
        var jonas = await NewMemberAsync(Role.Admin, "Jonas");

        Assert.Null(await AddKeyAsync(jonas, DateTimeOffset.UtcNow.AddHours(-1)));
        Assert.Equal(0, await CountKeysAsync(jonas));
    }

    [PostgresFact]
    public async Task APageOfAnotherAdminMakesNoKey()
    {
        var ona = await NewMemberAsync(Role.Admin, "Ona");
        var jonas = await NewMemberAsync(Role.Admin, "Jonas");

        // The page is still Jonas's, but another tab has signed in Ona.
        Assert.Equal(HttpStatusCode.Conflict, await TryToMakeAsync(ona.Browser, jonas, "My Claude"));
        Assert.Equal((0, 0), (await CountKeysAsync(ona), await CountKeysAsync(jonas)));
    }

    [PostgresFact]
    public async Task AKeyEndsWhenItsOwnerIsSignedOutEverywhere()
    {
        var ona = await NewMemberAsync(Role.Admin, "Ona");
        var jonas = await NewMemberAsync(Role.Admin, "Jonas");
        var (id, secret) = await MakeAsync(jonas);

        using var response = await ona.Browser.PostAsync($"/api/admin/people/{jonas.Learner}/sign-out", content: null);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        await AssertIsOverAsync(ona, id, secret);
    }

    [PostgresFact]
    public async Task ErasingTheOwnerRemovesTheirKeys()
    {
        await NewMemberAsync(Role.Admin, "Jonas");
        var ona = await NewMemberAsync(Role.Admin, "Ona");
        var (id, _) = await MakeAsync(ona);

        var (exitCode, output) = await _released.Api.RunAsync("erase", $"{ona.Learner}");

        Assert.True(exitCode == 0, output);
        Assert.Equal(0, await _released.Database.QueryAsync<long>($"SELECT count(*) FROM admin.keys WHERE id = '{id}'"));
    }

    [PostgresFact]
    public async Task AKeyNeedsANameAndAStrongSignInFromJustBefore()
    {
        var ona = await NewMemberAsync(Role.Admin, "Ona");
        var anHourLater = await _panel!.LaterAsync(ona, TimeSpan.FromHours(1));

        Assert.Equal(HttpStatusCode.Forbidden, await TryToMakeAsync(anHourLater, ona, "My Claude"));
        Assert.Equal(HttpStatusCode.OK, (await anHourLater.GetAsync("/api/admin/keys")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, await TryToMakeAsync(ona.Browser, ona, " "));
        Assert.Equal(0, await CountKeysAsync(ona));
    }

    [PostgresFact]
    public async Task AnEditorNeitherSeesNorMakesNorEndsKeys()
    {
        var ona = await NewMemberAsync(Role.Admin, "Ona");
        var (id, secret) = await MakeAsync(ona);
        var jonas = await NewMemberAsync(Role.Editor, "Jonas");

        Assert.Equal(HttpStatusCode.Forbidden, (await jonas.Browser.GetAsync("/api/admin/keys")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, await TryToMakeAsync(jonas.Browser, jonas, "My Claude"));
        Assert.Equal(HttpStatusCode.Forbidden, (await jonas.Browser.DeleteAsync($"/api/admin/keys/{id}")).StatusCode);
        Assert.NotNull(await UseAsync(secret));
    }

    [PostgresFact]
    public async Task ThePanelAndTheAccountTakeNoKey()
    {
        var ona = await NewMemberAsync(Role.Admin, "Ona");
        var (_, secret) = await MakeAsync(ona);
        using var claude = _panel!.NewBrowser();
        claude.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", secret);

        foreach (var path in (string[])["/api/admin/me", "/api/admin/keys", "/api/admin/lines"])
        {
            Assert.Equal(HttpStatusCode.NotFound, (await claude.GetAsync(path)).StatusCode);
        }

        Assert.DoesNotContain($"{ona.Learner}", await (await claude.GetAsync("/api/account")).Content.ReadAsStringAsync(), StringComparison.Ordinal);
    }

    /// <summary>The last step of making one, as if it had been asked for at that time.</summary>
    private async Task<MadeKey?> AddKeyAsync(Panel.Person owner, DateTimeOffset at)
    {
        await using var scope = _panel!.Services.CreateAsyncScope();
        return await scope.ServiceProvider.GetRequiredService<IKeyStore>().AddAsync(
            new RememberedLearner(owner.Learner, Guid.NewGuid()), KeyNameOf("My Claude"), ClaudeKey.Create(), at, CancellationToken.None);
    }

    private Task<Panel.Person> NewMemberAsync(Role role, string name) =>
        _panel!.NewMemberAsync(role, name, $"{name.ToLowerInvariant()}@{_domain}");

    private static async Task<(Guid Id, string Secret)> MakeAsync(Panel.Person by, string name = "My Claude")
    {
        using var response = await by.Browser.PostAsJsonAsync("/api/admin/keys", new { by = by.Learner, name });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var made = await response.Content.ReadFromJsonAsync<JsonElement>();
        return (made.GetProperty("key").GetProperty("id").GetGuid(), made.GetProperty("secret").GetString()!);
    }

    private static async Task<HttpStatusCode> TryToMakeAsync(HttpClient browser, Panel.Person by, string name)
    {
        using var response = await browser.PostAsJsonAsync("/api/admin/keys", new { by = by.Learner, name });
        return response.StatusCode;
    }

    private Task<long> CountKeysAsync(Panel.Person of) =>
        _released.Database.QueryAsync<long>($"SELECT count(*) FROM admin.keys WHERE learner_id = '{of.Learner}'");

    private static MemberName NameOf(string text) =>
        MemberName.TryRead(text, out var name) ? name : throw new ArgumentException("Not a name", nameof(text));

    private static KeyName KeyNameOf(string text) =>
        KeyName.TryRead(text, out var name) ? name : throw new ArgumentException("Not a name", nameof(text));

    private static async Task GiveAsync(Panel.Person by, Panel.Person to, string role)
    {
        using var response = await by.Browser.PutAsJsonAsync($"/api/admin/people/{to.Learner}", new { name = "Jonas", role });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    private static async Task<List<JsonElement>> ListAsync(Panel.Person by) =>
        (await by.Browser.GetFromJsonAsync<List<JsonElement>>("/api/admin/keys"))!;

    /// <param name="later">How long after now.</param>
    private async Task<KeyHolder?> UseAsync(string secret, TimeSpan later = default)
    {
        Assert.True(ClaudeKey.TryRead(secret, out var key));
        await using var scope = _panel!.Services.CreateAsyncScope();
        return await scope.ServiceProvider.GetRequiredService<IKeyStore>()
            .UseAsync(key, DateTimeOffset.UtcNow + later, CancellationToken.None);
    }

    private async Task AssertIsOverAsync(Panel.Person admin, Guid id, string secret)
    {
        Assert.Null(await UseAsync(secret));
        Assert.DoesNotContain(await ListAsync(admin), key => key.GetProperty("id").GetGuid() == id);
    }
}
