using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Gandrius.Api.Tests.Accounts;
using Gandrius.Api.Tests.Course;
using Gandrius.Application.Admin;
using Gandrius.Tests.Support;

namespace Gandrius.Api.Tests.Admin;

public sealed class PeopleEndpointsTests : IClassFixture<ReleasedCourse>, IDisposable
{
    private readonly ReleasedCourse _released;
    private readonly Panel? _panel;

    // Each test has addresses of its own, because they share a database.
    private readonly string _domain = $"{Guid.NewGuid():N}.example.com";

    public PeopleEndpointsTests(ReleasedCourse released)
    {
        _released = released;
        _panel = TestDatabase.IsAvailable ? new Panel(released) : null;
    }

    private FakeRoleEmails Emails => _panel!.Emails;

    public void Dispose() => _panel?.Dispose();

    [PostgresFact]
    public async Task AnAdminFindsSomeoneAndMakesThemAnEditor()
    {
        var ona = await NewAdminAsync("Ona");
        var lina = await _panel!.NewPersonAsync($"lina@{_domain}");

        var found = await FindAsync(ona, $" LINA@{_domain} ");
        Assert.Equal(
            $$"""{"learner":"{{lina.Learner}}","addresses":["lina@{{_domain}}"],"hasPasskey":true,"hasTwoSteps":false,"name":null,"role":null}""",
            found);

        Assert.Equal("done", await GiveAsync(ona, lina, "Lina", "editor"));

        // Every cookie from before the role has ended.
        Assert.Equal(HttpStatusCode.NotFound, (await lina.Browser.GetAsync("/api/admin/me")).StatusCode);
        await Panel.SignInAsync(lina);
        Assert.Equal("editor", (await lina.Browser.GetFromJsonAsync<JsonElement>("/api/admin/me")).GetProperty("role").GetString());
        Assert.Equal(["Lina: null > Editor by Ona"], Emails.Sent);
        Assert.Equal([$"lina@{_domain}"], Emails.News.Single().Person.Select(address => address.Value));
        Assert.Contains($"ona@{_domain}", Emails.News.Single().Admins.Select(address => address.Value));
        Assert.Equal([$"RoleGiven by {ona.Learner}"], await ReadHistoryAsync(lina));
    }

    [PostgresFact]
    public async Task ThePageShowsWhoHasARoleAndWhatEachMayDo()
    {
        var ona = await NewAdminAsync("Ona");
        var lina = await _panel!.NewPersonAsync($"lina@{_domain}");
        await GiveAsync(ona, lina, "Lina", "editor");
        await ona.Browser.GetAsync("/api/admin/me");

        var answer = await ona.Browser.GetFromJsonAsync<JsonElement>("/api/admin/people");

        var people = answer.GetProperty("people").EnumerateArray()
            .ToDictionary(person => person.GetProperty("learner").GetGuid());
        Assert.Equal(("Ona", "admin", null, true), Read(people[ona.Learner]));
        Assert.Equal(("Lina", "editor", "Ona", false), Read(people[lina.Learner]));
        Assert.Equal($"""["lina@{_domain}"]""", people[lina.Learner].GetProperty("addresses").GetRawText());
        Assert.Equal(
            ["editor", "admin"],
            answer.GetProperty("roles").EnumerateArray().Select(role => role.GetProperty("role").GetString()));

        static (string?, string?, string?, bool) Read(JsonElement person) => (
            person.GetProperty("name").GetString(),
            person.GetProperty("role").GetString(),
            person.GetProperty("givenBy").GetString(),
            person.GetProperty("lastHereAt").ValueKind is not JsonValueKind.Null);
    }

    [PostgresFact]
    public async Task ANewNameIsNoNews()
    {
        var ona = await NewAdminAsync("Ona");
        var lina = await _panel!.NewPersonAsync();
        await GiveAsync(ona, lina, "Lina", "editor");
        await Panel.SignInAsync(lina);

        Assert.Equal("done", await GiveAsync(ona, lina, "Linutė", "editor"));

        // They stay signed in too.
        Assert.Equal("Linutė", (await lina.Browser.GetFromJsonAsync<JsonElement>("/api/admin/me")).GetProperty("name").GetString());
        Assert.Single(Emails.Sent);
        Assert.Single(await ReadHistoryAsync(lina));
    }

    [PostgresFact]
    public async Task ARoleIsTakenAwayAtOnceAndCanComeBack()
    {
        var ona = await NewAdminAsync("Ona");
        var lina = await _panel!.NewMemberAsync(Role.Admin, "Lina", $"lina@{_domain}");

        Assert.Equal("done", await TakeAsync(ona, lina));
        Assert.Equal("done", await TakeAsync(ona, lina));

        Assert.Equal(HttpStatusCode.NotFound, (await lina.Browser.GetAsync("/api/admin/me")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await lina.Browser.GetAsync("/api/account")).StatusCode);
        Assert.Contains("\"name\":\"Lina\",\"role\":null", await FindAsync(ona, $"lina@{_domain}"), StringComparison.Ordinal);
        Assert.Equal("done", await GiveAsync(ona, lina, "Lina", "editor"));
        Assert.Equal(["Lina: Admin > null by Ona", "Lina: null > Editor by Ona"], Emails.Sent);
    }

    [PostgresFact]
    public async Task NobodyChangesTheirOwnRoleSoThereIsAlwaysAnAdmin()
    {
        var ona = await NewAdminAsync("Ona");
        var jonas = await NewAdminAsync("Jonas");

        Assert.Equal("is-yourself", await TakeAsync(ona, ona));
        Assert.Equal("is-yourself", await GiveAsync(ona, ona, "Ona", "editor"));

        // Both at once: the second one isn't an admin any more by then.
        var both = await Task.WhenAll(TakeRawAsync(ona, jonas), TakeRawAsync(jonas, ona));
        Assert.Equal([HttpStatusCode.OK, HttpStatusCode.NotFound], both.Order());
        Assert.Single(Emails.Sent);
    }

    [PostgresFact]
    public async Task ARoleNeedsAnAccountWithAKey()
    {
        var ona = await NewAdminAsync("Ona");
        var lina = await _panel!.NewPersonAsync($"lina@{_domain}");
        await _released.Database.ExecuteAsync(
            $"""
            DELETE FROM accounts.passkeys WHERE user_id IN (SELECT id FROM accounts.users WHERE learner_id = '{lina.Learner}')
            """);

        Assert.Equal("no-key", await GiveAsync(ona, lina, "Lina", "editor"));
        await _released.Database.ExecuteAsync(
            $"UPDATE progress.learners SET deleted_at = now() WHERE id = '{lina.Learner}'");
        Assert.Equal("no-account", await GiveAsync(ona, lina, "Lina", "editor"));
        Assert.Null(await FindAsync(ona, $"lina@{_domain}"));
        Assert.Null(await FindAsync(ona, "lina"));
        Assert.Empty(Emails.Sent);
    }

    [PostgresFact]
    public async Task ARoleNeedsAStrongSignInFromJustBefore()
    {
        var ona = await NewAdminAsync("Ona");
        var lina = await _panel!.NewPersonAsync();
        var anHourLater = ona with { Browser = await _panel.LaterAsync(ona, TimeSpan.FromHours(1)) };

        Assert.Equal(HttpStatusCode.OK, (await anHourLater.Browser.GetAsync("/api/admin/people")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, await TakeRawAsync(anHourLater, lina));
        using var given = await anHourLater.Browser.PutAsJsonAsync(
            $"/api/admin/people/{lina.Learner}", new { name = "Lina", role = "editor" });
        Assert.Equal(HttpStatusCode.Forbidden, given.StatusCode);
        Assert.Empty(Emails.Sent);
    }

    [PostgresFact]
    public async Task SigningSomeoneOutEndsEveryCookie()
    {
        var ona = await NewAdminAsync("Ona");
        var lina = await _panel!.NewMemberAsync(Role.Editor, "Lina");

        using var response = await ona.Browser.PostAsync($"/api/admin/people/{lina.Learner}/sign-out", content: null);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await lina.Browser.GetAsync("/api/admin/me")).StatusCode);
        Assert.Contains($"SignedOut by {ona.Learner}", await ReadHistoryAsync(lina));
        await Panel.SignInAsync(lina);
        Assert.Equal(HttpStatusCode.OK, (await lina.Browser.GetAsync("/api/admin/me")).StatusCode);
    }

    [PostgresFact]
    public async Task AnEditorSeesNoAddresses()
    {
        var jonas = await _panel!.NewMemberAsync(Role.Editor, "Jonas");

        Assert.Equal(HttpStatusCode.Forbidden, (await jonas.Browser.GetAsync("/api/admin/people")).StatusCode);
        using var found = await jonas.Browser.PostAsJsonAsync("/api/admin/people/find", new { address = "ona@example.com" });
        Assert.Equal(HttpStatusCode.Forbidden, found.StatusCode);
    }

    private Task<Panel.Person> NewAdminAsync(string name) =>
        _panel!.NewMemberAsync(Role.Admin, name, $"{name.ToLowerInvariant()}@{_domain}");

    /// <returns>The only one with this address, without the times. Null when there's none.</returns>
    private static async Task<string?> FindAsync(Panel.Person by, string address)
    {
        using var response = await by.Browser.PostAsJsonAsync("/api/admin/people/find", new { address });
        var found = await response.Content.ReadFromJsonAsync<List<Dictionary<string, JsonElement>>>();
        return found!.SingleOrDefault() is { } person
            ? JsonSerializer.Serialize(person.Where(each => each.Key is not ("learningSince" or "lastSeenAt"))
                .ToDictionary(each => each.Key, each => each.Value))
            : null;
    }

    private static async Task<string?> GiveAsync(Panel.Person by, Panel.Person to, string name, string role)
    {
        using var response = await by.Browser.PutAsJsonAsync($"/api/admin/people/{to.Learner}", new { name, role });
        return (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("result").GetString();
    }

    private static async Task<string?> TakeAsync(Panel.Person by, Panel.Person from)
    {
        using var response = await by.Browser.DeleteAsync($"/api/admin/people/{from.Learner}");
        return (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("result").GetString();
    }

    private static async Task<HttpStatusCode> TakeRawAsync(Panel.Person by, Panel.Person from)
    {
        using var response = await by.Browser.DeleteAsync($"/api/admin/people/{from.Learner}");
        return response.StatusCode;
    }

    private Task<string[]> ReadHistoryAsync(Panel.Person person) => _released.Database.QueryAsync<string[]>(
        $"""
        SELECT array_agg(kind || ' by ' || coalesce("by"::text, 'a command') ORDER BY id)
        FROM admin.changes WHERE subject = '{person.Learner}'
        """);
}
