using System.Buffers.Text;
using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text.Json;
using System.Web;
using Gandrius.Api.Tests.Course;
using Gandrius.Application.Accounts;
using Gandrius.Tests.Support;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;

namespace Gandrius.Api.Tests.Accounts;

public sealed class AccountEndpointsTests : IClassFixture<ReleasedCourse>, IDisposable
{
    private readonly ReleasedCourse _released;
    private readonly WebApplicationFactory<Program>? _api;

    // Every client is a browser with its own cookies.
    private readonly HttpClient _browser = new();

    // Every test has people of its own.
    private readonly string _ona = FakeGoogle.NewPerson();

    public AccountEndpointsTests(ReleasedCourse released)
    {
        _released = released;
        if (TestDatabase.IsAvailable)
        {
            _api = FakeGoogle.AddTo(released.Api);
            _browser = NewBrowser();
        }
    }

    public void Dispose()
    {
        _browser.Dispose();
        _api?.Dispose();
    }

    [PostgresFact]
    public async Task GoogleIsAskedOnlyWhoItIsAndTheAddress()
    {
        using var response = await _browser.GetAsync("/api/account/google?returnTo=/words");

        Assert.Equal(HttpStatusCode.Redirect, response.StatusCode);
        Assert.Equal("accounts.google.com", response.Headers.Location!.Host);
        var query = HttpUtility.ParseQueryString(response.Headers.Location.Query);
        Assert.Equal("openid email", query["scope"]);
        Assert.Equal("our-id", query["client_id"]);
        Assert.Equal("https://localhost/api/account/google/callback", query["redirect_uri"]);
        Assert.Equal("S256", query["code_challenge_method"]);

        // With this name, no other site under the same domain can put one in the browser.
        Assert.Matches(
            "^__Host-google-.+; path=/; secure; samesite=lax; httponly$",
            Assert.Single(response.Headers.GetValues("Set-Cookie")));
    }

    [PostgresFact]
    public async Task AGuestWhoSignsInKeepsTheirProgressAndGoesBackToThePage()
    {
        var key = NewKey();
        var guest = await StartAsync(_browser, key);

        Assert.Equal("/words?sort=new", await FakeGoogle.SignInAsync(_browser, _ona, "/words?sort=new"));

        Assert.Equal(guest, await ReadLearnerAsync(_browser));
        await AssertAccountAsync(_browser, guest, """[{ "way": "google", "address": "ona@example.com" }]""");
        using var late = await SendKeyAsync(NewBrowser(), key);
        Assert.Equal(HttpStatusCode.Unauthorized, late.StatusCode);
    }

    [PostgresFact]
    public async Task SomeoneNewFromGoogleIsWelcomedOnce()
    {
        var emails = new FakeEmails();
        using var api = _api!.WithWebHostBuilder(host => host.ConfigureTestServices(
            services => services.AddSingleton<IAccountEmails>(emails)));
        using var browser = NewBrowser(api);

        await FakeGoogle.SignInAsync(browser, _ona);
        await FakeGoogle.SignInAsync(browser, _ona);
        Assert.Equal("ona@example.com", Assert.Single(emails.Welcomes));

        // Without an address that Google has checked, there's nobody to write to.
        await FakeGoogle.SignInAsync(
            browser, FakeGoogle.NewPerson().Replace("true", "false", StringComparison.Ordinal));
        Assert.Single(emails.Welcomes);
    }

    [PostgresFact]
    public async Task AGuestKeyDoesNotTakeThePlaceOfSomeoneWhoIsSignedIn()
    {
        await FakeGoogle.SignInAsync(_browser, _ona);
        var ona = await ReadLearnerAsync(_browser);

        // As a tab sends it that asked who is here just before.
        using var late = await SendKeyAsync(_browser, NewKey());

        Assert.Equal(HttpStatusCode.Conflict, late.StatusCode);
        Assert.Equal(ona, await ReadLearnerAsync(_browser));
    }

    [PostgresFact]
    public async Task AnotherDeviceGetsTheSameLearner()
    {
        var guest = await StartAsync(_browser, NewKey());
        await FakeGoogle.SignInAsync(_browser, _ona);
        using var phone = NewBrowser();
        await StartAsync(phone, NewKey());

        await FakeGoogle.SignInAsync(phone, _ona);

        Assert.Equal(guest, await ReadLearnerAsync(phone));
        Assert.Equal(guest, await ReadLearnerAsync(_browser));
    }

    [PostgresFact]
    public async Task AnAddressThatGoogleHasNotVerifiedIsNotKept()
    {
        await FakeGoogle.SignInAsync(_browser, _ona.Replace("true", "false", StringComparison.Ordinal));

        await AssertAccountAsync(_browser, await ReadLearnerAsync(_browser), """[{ "way": "google", "address": null }]""");
    }

    [PostgresFact]
    public async Task AGuestHasNoAccount()
    {
        await AssertAccountAsync(_browser, learner: null, waysToSignIn: "[]");
        var guest = await StartAsync(_browser, NewKey());
        await AssertAccountAsync(_browser, guest, waysToSignIn: "[]");

        using var response = await _browser.DeleteAsync($"/api/account?learner={guest}");
        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [PostgresFact]
    public async Task WhoeverCancelsIsStillAGuestAndHearsAboutIt()
    {
        var guest = await StartAsync(_browser, NewKey());
        var state = await FakeGoogle.AskAsync(_browser, "/words?sort=new");

        using var response = await _browser.GetAsync($"/api/account/google/callback?error=access_denied&state={state}");

        Assert.Equal("/words?sort=new&sign-in=cancelled", response.Headers.Location?.OriginalString);
        Assert.Equal(guest, await ReadLearnerAsync(_browser));
        await AssertAccountAsync(_browser, guest, waysToSignIn: "[]");
    }

    [PostgresFact]
    public async Task ACallbackCountsOnceAndOnlyInTheBrowserThatAsked()
    {
        var callback = $"/api/account/google/callback?code={Uri.EscapeDataString(_ona)}&state=";
        var state = await FakeGoogle.AskAsync(_browser, "/words");

        using var someoneElse = NewBrowser();
        foreach (var (browser, address, expected) in ((HttpClient, string, string)[])
            [
                (someoneElse, callback + state, "/words?sign-in=failed"),
                (_browser, callback + "made-up", "/?sign-in=failed"),
                (_browser, callback, "/?sign-in=failed"),
                (_browser, callback + state, "/words"),
                (_browser, callback + state, "/words?sign-in=failed"),
            ])
        {
            using var response = await browser.GetAsync(address);
            Assert.Equal(expected, response.Headers.Location?.OriginalString);
        }

        Assert.Null(await ReadLearnerAsync(someoneElse));
        Assert.NotNull(await ReadLearnerAsync(_browser));
    }

    [PostgresFact]
    public async Task WhenSavingFailsTheLearnerIsNotLeftWithAnErrorInJson()
    {
        var state = await FakeGoogle.AskAsync(_browser, "/words");

        using var response = await _browser.GetAsync(
            $"/api/account/google/callback?code={Uri.EscapeDataString("""{ "email": "ona@example.com" }""")}&state={state}");

        Assert.Equal("/words?sign-in=failed", response.Headers.Location?.OriginalString);
    }

    [PostgresFact]
    public async Task WhenGoogleCannotBeReachedTheyGoBackToThePage() =>
        Assert.Equal("/words?sign-in=failed", await FakeGoogle.SignInAsync(_browser, FakeGoogle.Unreachable, "/words"));

    [PostgresTheory]
    [InlineData("https://example.com")]
    [InlineData("//example.com")]
    [InlineData("/\\example.com")]
    [InlineData("words")]
    [InlineData("~/words")]
    public async Task ComesBackToThisSiteOnly(string page)
    {
        using var response = await _browser.GetAsync($"/api/account/google?returnTo={Uri.EscapeDataString(page)}");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [PostgresFact]
    public async Task AnotherSiteCannotStartASignIn()
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/account/google");
        request.Headers.Add("Sec-Fetch-Site", "cross-site");
        using var response = await _browser.SendAsync(request);

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [PostgresFact]
    public async Task WithoutAClientIdTheApiWorksAndGoogleDoesNot()
    {
        using var browser = NewBrowser(_released.Api);

        using var response = await browser.GetAsync("/api/account/google");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        await AssertAccountAsync(browser, learner: null, waysToSignIn: "[]", offered: """["email", "passkey"]""");
    }

    [PostgresFact]
    public async Task SigningOutOnlyForgetsThisBrowser()
    {
        await FakeGoogle.SignInAsync(_browser, _ona);
        using var phone = NewBrowser();
        await FakeGoogle.SignInAsync(phone, _ona);
        var signOut = $"/api/account/sign-out?learner={await ReadLearnerAsync(_browser)}";

        using var response = await _browser.PostAsync(signOut, content: null);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        using var again = await _browser.PostAsync(signOut, content: null);
        Assert.Equal(HttpStatusCode.NoContent, again.StatusCode);
        Assert.Null(await ReadLearnerAsync(_browser));
        Assert.NotNull(await ReadLearnerAsync(phone));
    }

    [PostgresFact]
    public async Task ADeletedAccountIsSignedOutEverywhereAndComesBackWithTheNextSignIn()
    {
        var learner = await StartAsync(_browser, NewKey());
        await FakeGoogle.SignInAsync(_browser, _ona);
        using var phone = NewBrowser();
        await FakeGoogle.SignInAsync(phone, _ona);

        using var response = await _browser.DeleteAsync($"/api/account?learner={learner}");

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Null(await ReadLearnerAsync(_browser));
        Assert.Null(await ReadLearnerAsync(phone));
        Assert.True(await IsDeletedAsync(learner));

        await FakeGoogle.SignInAsync(phone, _ona);
        Assert.Equal(learner, await ReadLearnerAsync(phone));
        Assert.False(await IsDeletedAsync(learner));
    }

    [PostgresFact]
    public async Task SomeoneElseWhoHasSignedInMeanwhileIsNeitherSignedOutNorDeleted()
    {
        await FakeGoogle.SignInAsync(_browser, _ona);
        var ona = await ReadLearnerAsync(_browser);
        await FakeGoogle.SignInAsync(_browser, FakeGoogle.NewPerson());
        var jonas = await ReadLearnerAsync(_browser);
        Assert.NotEqual(ona, jonas);

        using var signOut = await _browser.PostAsync($"/api/account/sign-out?learner={ona}", content: null);
        using var delete = await _browser.DeleteAsync($"/api/account?learner={ona}");

        Assert.Equal((HttpStatusCode.Conflict, HttpStatusCode.Conflict), (signOut.StatusCode, delete.StatusCode));
        Assert.Equal(jonas, await ReadLearnerAsync(_browser));
        Assert.False(await IsDeletedAsync(ona));
    }

    [PostgresFact]
    public async Task DeletingNeedsASignInFromTheLastTenMinutes()
    {
        await FakeGoogle.SignInAsync(_browser, _ona);
        var learner = await ReadLearnerAsync(_browser);
        var cookie = await CopyCookieAsync(_ona);
        using var later = LaterApi();
        using var request = new HttpRequestMessage(HttpMethod.Delete, $"/api/account?learner={learner}");
        request.Headers.Add("Cookie", cookie);

        using var response = await NewBrowser(later).SendAsync(request);

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        Assert.False(await IsDeletedAsync(learner));
    }

    [PostgresFact]
    public async Task AnAccountGetsGoogleToo()
    {
        // Someone who signs in with a code.
        await FakeGoogle.SignInAsync(_browser, _ona);
        var learner = await ReadLearnerAsync(_browser);
        await _released.Database.ExecuteAsync(
            $"""
            UPDATE accounts.logins SET login_provider = 'email', provider_key = '{learner}@example.com'
            WHERE user_id = (SELECT id FROM accounts.users WHERE learner_id = '{learner}')
            """);
        var google = FakeGoogle.NewPerson();

        using var question = await _browser.GetAsync($"/api/account/google?returnTo=/settings&addTo={learner}");
        Assert.Equal("select_account", HttpUtility.ParseQueryString(question.Headers.Location!.Query)["prompt"]);
        Assert.Equal("/settings", await FakeGoogle.SignInAsync(_browser, google, "/settings", addTo: learner));

        Assert.Equal(learner, await ReadLearnerAsync(_browser));
        using var phone = NewBrowser();
        await FakeGoogle.SignInAsync(phone, google);
        Assert.Equal(learner, await ReadLearnerAsync(phone));

        // Once more changes nothing, and another one is too many.
        Assert.Equal("/settings", await FakeGoogle.SignInAsync(_browser, google, "/settings", addTo: learner));
        Assert.Equal(
            "/settings?sign-in=has-another",
            await FakeGoogle.SignInAsync(_browser, FakeGoogle.NewPerson(), "/settings", addTo: learner));
    }

    [PostgresFact]
    public async Task AGoogleAccountWithProgressOfItsOwnIsNotAdded()
    {
        var jonas = FakeGoogle.NewPerson();
        using var phone = NewBrowser();
        await FakeGoogle.SignInAsync(phone, jonas);
        await FakeGoogle.SignInAsync(_browser, _ona);
        var ona = await ReadLearnerAsync(_browser);

        Assert.Equal("/settings?sign-in=taken", await FakeGoogle.SignInAsync(_browser, jonas, "/settings", addTo: ona));

        // Another tab has signed in as someone else, or a guest made up the address.
        Assert.Equal("/?sign-in=not-added", await FakeGoogle.SignInAsync(phone, FakeGoogle.NewPerson(), addTo: ona));
        using var guest = NewBrowser();
        Assert.Equal("/?sign-in=not-added", await FakeGoogle.SignInAsync(guest, FakeGoogle.NewPerson(), addTo: ona));
        Assert.Null(await ReadLearnerAsync(guest));
        Assert.Equal("/?sign-in=not-added", await FakeGoogle.SignInAsync(_browser, FakeGoogle.Unreachable, addTo: ona));
        Assert.Equal(ona, await ReadLearnerAsync(_browser));
    }

    [PostgresFact]
    public async Task AddingNeedsASignInFromTheLastTenMinutes()
    {
        await FakeGoogle.SignInAsync(_browser, _ona);
        var learner = await ReadLearnerAsync(_browser);
        using var later = LaterApi();
        using var browser = NewBrowser(later);
        var cookie = await CopyCookieAsync(_ona);
        browser.DefaultRequestHeaders.Add("Cookie", cookie);

        Assert.True(await HasJustSignedInAsync(_browser));
        Assert.False(await HasJustSignedInAsync(browser));
        using var email = await browser.PostAsJsonAsync(
            $"/api/account/code/add?learner={learner}", new { email = "ona@example.com", code = "012345" });
        Assert.Equal(HttpStatusCode.Forbidden, email.StatusCode);

        // Nor can they add or remove a passkey.
        using var ask = await browser.PostAsync($"/api/account/passkeys/new?learner={learner}", content: null);
        using var add = await browser.PostAsJsonAsync($"/api/account/passkeys?learner={learner}", new { credential = "" });
        using var remove = await browser.DeleteAsync($"/api/account/passkeys/AAAA?learner={learner}");
        Assert.All([ask, add, remove], answer => Assert.Equal(HttpStatusCode.Forbidden, answer.StatusCode));

        using var question = await browser.GetAsync($"/api/account/google?returnTo=/settings&addTo={learner}");
        var state = HttpUtility.ParseQueryString(question.Headers.Location!.Query)["state"]!;
        using var back = new HttpRequestMessage(
            HttpMethod.Get,
            $"/api/account/google/callback?code={Uri.EscapeDataString(FakeGoogle.NewPerson())}&state={Uri.EscapeDataString(state)}");
        back.Headers.Add("Cookie", $"{cookie}; {question.Headers.GetValues("Set-Cookie").Single().Split(';')[0]}");
        using var answer = await NewBrowser(later).SendAsync(back);
        Assert.Equal("/settings?sign-in=too-long-ago", answer.Headers.Location?.OriginalString);
    }

    [PostgresFact]
    public async Task TheCourseIsTheSameForSomeoneWhoIsSignedIn()
    {
        await FakeGoogle.SignInAsync(_browser, _ona);

        using var mine = await _browser.GetAsync("/api/course");
        using var guests = await NewBrowser().GetAsync("/api/course");

        Assert.False(mine.Headers.Contains("Set-Cookie"));
        Assert.Equal(guests.Headers.ToString(), mine.Headers.ToString());
        Assert.Equal(await guests.Content.ReadAsStringAsync(), await mine.Content.ReadAsStringAsync());
    }

    [PostgresFact]
    public async Task ACommandErasesSomeoneAndTheirBrowserCannotBringThemBack()
    {
        var key = NewKey();
        var guest = await StartAsync(_browser, key);

        Assert.Equal((0, $"{guest} is erased for good." + Environment.NewLine), await _released.Api.RunAsync("erase", guest));

        Assert.Null(await ReadLearnerAsync(_browser));
        using var late = await SendKeyAsync(_browser, key);
        Assert.Equal(HttpStatusCode.Gone, late.StatusCode);
        Assert.Equal((1, $"There is no learner {guest}." + Environment.NewLine), await _released.Api.RunAsync("erase", guest));
    }

    [PostgresFact]
    public async Task ACommandFindsWhoHasAnAddress()
    {
        var address = $"{Guid.NewGuid():N}@example.com";
        await FakeGoogle.SignInAsync(_browser, _ona.Replace("ona@example.com", address, StringComparison.Ordinal));

        var (exitCode, output) = await _released.Api.RunAsync("find", address);

        Assert.Equal(0, exitCode);
        Assert.StartsWith($"{await ReadLearnerAsync(_browser)}  since 20", output, StringComparison.Ordinal);
        Assert.Equal((1, "Nobody has this address." + Environment.NewLine), await _released.Api.RunAsync("find", "a@example.com"));
    }

    [PostgresFact]
    public async Task AGuestJoinsAnAccountOnlyWhenTheLearnerSaysSo()
    {
        using var phone = NewBrowser();
        await FakeGoogle.SignInAsync(phone, _ona);
        var key = NewKey();
        var guest = await StartAsync(_browser, key);
        var answered = new
        {
            kind = "answer",
            id = Guid.NewGuid(),
            itemId = "w-kava",
            isRight = true,
            isPractice = false,
            isRepeat = false,
            at = DateTimeOffset.UtcNow,
        };
        using var saved = await _browser.PostAsJsonAsync("/api/progress/events", new { events = new[] { answered } });
        Assert.Equal(HttpStatusCode.OK, saved.StatusCode);
        Assert.Equal((HttpStatusCode.OK, "no-account"), await JoinAsync(_browser, key, guest));

        await FakeGoogle.SignInAsync(_browser, _ona);

        var account = await ReadLearnerAsync(_browser);
        Assert.Equal((HttpStatusCode.OK, "ask"), await JoinAsync(_browser, key, account));
        Assert.Equal((HttpStatusCode.OK, "joined"), await JoinAsync(_browser, key, account, add: true));
        Assert.Equal((HttpStatusCode.OK, "joined"), await JoinAsync(_browser, key, account, add: false));
        var progress = await phone.GetFromJsonAsync<JsonElement>("/api/progress");
        Assert.Equal(1, progress.GetProperty("items").GetProperty("w-kava").GetProperty("strength").GetInt32());

        // Someone can ask us to erase them with the number that they had as a guest.
        Assert.Equal(
            (1, $"Nothing is erased. {guest} has joined an account: erase {account} instead." + Environment.NewLine),
            await _released.Api.RunAsync("erase", guest));
    }

    [PostgresFact]
    public async Task AnAnswerForTheAccountOfSomeoneElseDoesNothing()
    {
        // Another tab has signed in as someone else since the question.
        await FakeGoogle.SignInAsync(_browser, _ona);

        Assert.Equal(HttpStatusCode.Conflict, (await JoinAsync(_browser, NewKey(), Guid.NewGuid().ToString(), add: true)).Status);
        Assert.Equal(HttpStatusCode.BadRequest, (await JoinAsync(_browser, "short", await ReadLearnerAsync(_browser))).Status);
    }

    private static string NewKey() => Base64Url.EncodeToString(RandomNumberGenerator.GetBytes(32));

    private static async Task<HttpResponseMessage> SendKeyAsync(HttpClient browser, string key) =>
        await browser.PostAsJsonAsync("/api/progress/events", new { guestKey = key, events = Array.Empty<object>() });

    private static async Task<string> StartAsync(HttpClient browser, string key)
    {
        using var response = await SendKeyAsync(browser, key);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("learner").GetString()!;
    }

    private static async Task<(HttpStatusCode Status, string? Outcome)> JoinAsync(
        HttpClient browser, string key, string? learner, bool? add = null)
    {
        using var response = await browser.PostAsJsonAsync("/api/account/guest", new { guestKey = key, learner, add });
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        return (response.StatusCode, body.TryGetProperty("outcome", out var outcome) ? outcome.GetString() : null);
    }

    private static async Task<string?> ReadLearnerAsync(HttpClient browser)
    {
        using var response = await browser.GetAsync("/api/progress");
        return response.StatusCode == HttpStatusCode.NoContent
            ? null
            : (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("learner").GetString();
    }

    private static async Task AssertAccountAsync(
        HttpClient browser, string? learner, string waysToSignIn, string offered = """["google", "email", "passkey"]""")
    {
        using var response = await browser.GetAsync("/api/account");
        Assert.True(response.Headers.CacheControl?.NoStore);
        var account = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(learner, account.GetProperty("learner").GetString());
        AssertJson(waysToSignIn, account.GetProperty("waysToSignIn"));
        AssertJson(offered, account.GetProperty("offered"));
    }

    private static void AssertJson(string expected, JsonElement actual) =>
        Assert.True(JsonElement.DeepEquals(JsonElement.Parse(expected), actual), actual.GetRawText());

    private static HttpClient NewBrowser(WebApplicationFactory<Program> api) => api.CreateClient(
        new WebApplicationFactoryClientOptions { BaseAddress = new Uri("https://localhost"), AllowAutoRedirect = false });

    private static async Task<bool> HasJustSignedInAsync(HttpClient browser) =>
        (await browser.GetFromJsonAsync<JsonElement>("/api/account")).GetProperty("hasJustSignedIn").GetBoolean();

    private HttpClient NewBrowser() => NewBrowser(_api!);

    /// <summary>Its clock is eleven minutes ahead.</summary>
    private WebApplicationFactory<Program> LaterApi() => _api!.WithWebHostBuilder(host => host.ConfigureTestServices(
        services => services.AddSingleton<TimeProvider>(new LaterClock(TimeSpan.FromMinutes(11)))));

    /// <summary>The cookie of someone who has just signed in, to use in another copy of the API.</summary>
    private async Task<string> CopyCookieAsync(string person)
    {
        using var browser = NewBrowser();
        return await FakeGoogle.SignInAndCopyCookieAsync(browser, person);
    }

    private Task<bool> IsDeletedAsync(string? learner) => _released.Database.QueryAsync<bool>(
        $"SELECT deleted_at IS NOT NULL FROM progress.learners WHERE id = '{learner}'");

    private sealed class LaterClock(TimeSpan later) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => base.GetUtcNow() + later;
    }
}
