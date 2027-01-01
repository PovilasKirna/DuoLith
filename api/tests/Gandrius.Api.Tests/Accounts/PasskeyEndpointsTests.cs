using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using Gandrius.Api.Tests.Course;
using Gandrius.Application.Accounts;
using Gandrius.Tests.Support;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;

namespace Gandrius.Api.Tests.Accounts;

public sealed class PasskeyEndpointsTests : IClassFixture<ReleasedCourse>, IDisposable
{
    private readonly ReleasedCourse _released;
    private readonly FakeEmails _emails = new();
    private readonly FakeDevice _phone = new();
    private readonly WebApplicationFactory<Program>? _api;
    private readonly HttpClient _browser = new();

    public PasskeyEndpointsTests(ReleasedCourse released)
    {
        _released = released;
        if (TestDatabase.IsAvailable)
        {
            _api = FakeGoogle.AddTo(released.Api.WithWebHostBuilder(host => host.ConfigureTestServices(
                services => services.AddSingleton<IAccountEmails>(_emails).AddSingleton<IStartupFilter, SignInReader>())));
            _browser = NewBrowser(_api);
        }
    }

    public void Dispose()
    {
        _phone.Dispose();
        _browser.Dispose();
        _api?.Dispose();
    }

    [PostgresFact]
    public async Task APasskeySignsInToTheAccountItWasAddedTo()
    {
        var learner = await SignInWithGoogleAsync(_browser);
        _browser.DefaultRequestHeaders.Add("User-Agent", "Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Firefox/140.0");

        Assert.Equal("added", await AddAsync(_browser, learner, _phone));

        Assert.Equal(("ona@example.com", "Firefox on Linux"), Assert.Single(_emails.Passkeys));
        var passkey = Assert.Single((await _browser.GetFromJsonAsync<JsonElement>("/api/account/passkeys")).EnumerateArray());
        Assert.Equal(_phone.Id, passkey.GetProperty("id").GetString());
        Assert.Equal("Firefox on Linux", passkey.GetProperty("name").GetString());

        using var other = NewBrowser(_api!);
        Assert.Equal("signed-in", await SignInAsync(other, _phone));
        var account = await ReadAccountAsync(other);
        Assert.Equal(learner, account.GetProperty("learner").GetString());
        Assert.True(account.GetProperty("hasJustSignedIn").GetBoolean());
        Assert.Equal("signed-in", await SignInAsync(other, _phone));
    }

    [PostgresFact]
    public async Task APasskeyThatDoesntSayHowToReachItWorksToo()
    {
        _phone.SaysHowToReachIt = false;
        var learner = await SignInWithGoogleAsync(_browser);

        Assert.Equal("added", await AddAsync(_browser, learner, _phone));

        var passkeys = await _browser.GetFromJsonAsync<JsonElement>("/api/account/passkeys");
        Assert.Equal(_phone.Id, Assert.Single(passkeys.EnumerateArray()).GetProperty("id").GetString());
        using var computer = new FakeDevice();
        Assert.Equal("added", await AddAsync(_browser, learner, computer));
        using var other = NewBrowser(_api!);
        Assert.Equal("signed-in", await SignInAsync(other, _phone));
        using var removed = await _browser.DeleteAsync($"/api/account/passkeys/{_phone.Id}?learner={learner}");
        Assert.Equal(HttpStatusCode.NoContent, removed.StatusCode);
    }

    [PostgresFact]
    public async Task TheQuestionAsksForSomeoneWhoIsCheckedAndForAnAccountTheDeviceKnows()
    {
        var learner = await SignInWithGoogleAsync(_browser);
        await AddAsync(_browser, learner, _phone);
        var toAdd = await AskForNewAsync(_browser, learner);

        Assert.Equal("localhost", toAdd.GetProperty("rp").GetProperty("id").GetString());
        Assert.Equal("ona@example.com", toAdd.GetProperty("user").GetProperty("name").GetString());
        var wanted = toAdd.GetProperty("authenticatorSelection");
        Assert.Equal("required", wanted.GetProperty("userVerification").GetString());
        Assert.Equal("required", wanted.GetProperty("residentKey").GetString());

        // So that the same phone doesn't get a second one.
        var known = Assert.Single(toAdd.GetProperty("excludeCredentials").EnumerateArray());
        Assert.Equal(_phone.Id, known.GetProperty("id").GetString());

        // Someone who isn't signed in learns nothing about anyone's passkeys.
        using var other = NewBrowser(_api!);
        using var response = await other.PostAsync("/api/account/passkeys/question", content: null);
        Assert.Matches(
            "^__Host-passkey=[^;]+; max-age=600; path=/; secure; samesite=strict; httponly$",
            Assert.Single(response.Headers.GetValues("Set-Cookie")));
        var toSignIn = (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("options");
        Assert.Equal("required", toSignIn.GetProperty("userVerification").GetString());
        Assert.False(toSignIn.TryGetProperty("allowCredentials", out var allowed) && allowed.GetArrayLength() > 0);
    }

    [PostgresFact]
    public async Task RemovingAPasskeySignsOutEveryOtherBrowser()
    {
        var learner = await SignInWithGoogleAsync(_browser);
        using var computer = new FakeDevice();
        await AddAsync(_browser, learner, _phone);
        await AddAsync(_browser, learner, computer);
        using var other = NewBrowser(_api!);
        await SignInAsync(other, _phone);

        using var removed = await _browser.DeleteAsync($"/api/account/passkeys/{_phone.Id}?learner={learner}");
        Assert.Equal(HttpStatusCode.NoContent, removed.StatusCode);

        Assert.Null((await ReadAccountAsync(other)).GetProperty("learner").GetString());
        Assert.Equal("refused", await SignInAsync(other, _phone));
        Assert.Equal("signed-in", await SignInAsync(other, computer));

        // This one goes on, and a second try doesn't sign out anyone.
        using var again = await _browser.DeleteAsync($"/api/account/passkeys/{_phone.Id}?learner={learner}");
        using var none = await _browser.DeleteAsync($"/api/account/passkeys/!?learner={learner}");
        Assert.Equal((HttpStatusCode.NoContent, HttpStatusCode.NoContent), (again.StatusCode, none.StatusCode));
        Assert.True((await ReadAccountAsync(_browser)).GetProperty("hasJustSignedIn").GetBoolean());
        Assert.Equal(learner, (await ReadAccountAsync(other)).GetProperty("learner").GetString());
    }

    [PostgresFact]
    public async Task OnlySigningInWithThePasskeyIsStrong()
    {
        Assert.Null(await SignInReader.ReadAsync(_browser));
        var learner = await SignInWithGoogleAsync(_browser);
        using var computer = new FakeDevice();
        await AddAsync(_browser, learner, _phone);
        await AddAsync(_browser, learner, computer);

        // Having a passkey isn't enough. Whoever got in with Google alone can add one.
        Assert.False((await SignInReader.ReadAsync(_browser))!.IsStrong);

        await SignInAsync(_browser, _phone);
        var before = await SignInReader.ReadAsync(_browser);
        Assert.True(before!.IsStrong);

        // It makes a new cookie, which has to say the same.
        using var removed = await _browser.DeleteAsync($"/api/account/passkeys/{computer.Id}?learner={learner}");
        Assert.Equal(HttpStatusCode.NoContent, removed.StatusCode);
        Assert.Equal(before, await SignInReader.ReadAsync(_browser));

        await FakeGoogle.SignInAsync(_browser, FakeGoogle.NewPerson());
        Assert.False((await SignInReader.ReadAsync(_browser))!.IsStrong);
    }

    [PostgresFact]
    public async Task NobodyRemovesSomeoneElsesPasskey()
    {
        await AddAsync(_browser, await SignInWithGoogleAsync(_browser), _phone);
        using var other = NewBrowser(_api!);
        var jonas = await SignInWithGoogleAsync(other);

        using var response = await other.DeleteAsync($"/api/account/passkeys/{_phone.Id}?learner={jonas}");

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal("signed-in", await SignInAsync(other, _phone));
    }

    [PostgresFact]
    public async Task AWrongAnswerIsRefused()
    {
        var learner = await SignInWithGoogleAsync(_browser);
        await AddAsync(_browser, learner, _phone);
        using var other = NewBrowser(_api!);

        _phone.Site = "https://gandrius.example";
        Assert.Equal("refused", await SignInAsync(other, _phone));
        using var computer = new FakeDevice { Site = _phone.Site };
        Assert.Equal("refused", await AddAsync(_browser, learner, computer));

        (_phone.Site, computer.Site) = ("https://localhost", "https://localhost");
        _phone.ChecksWhoItIs = computer.ChecksWhoItIs = false;
        Assert.Equal("refused", await SignInAsync(other, _phone));
        Assert.Equal("refused", await AddAsync(_browser, learner, computer));

        _phone.ChecksWhoItIs = true;
        Assert.Equal("refused", await SignInAsync(other, _phone, answer => answer["response"]!["signature"] = "MAYCAQECAQE"));
        Assert.Equal("refused", await SignInAsync(other, _phone, answer => answer.Clear()));

        Assert.Null((await ReadAccountAsync(other)).GetProperty("learner").GetString());
        Assert.Single(_emails.Passkeys);
    }

    [PostgresFact]
    public async Task AQuestionHasOneAnswerInOneBrowser()
    {
        var learner = await SignInWithGoogleAsync(_browser);
        await AddAsync(_browser, learner, _phone);
        using var other = NewBrowser(_api!);
        var question = await AskAsync(other);
        var answer = _phone.Answer(question);

        // Someone who got hold of the answer.
        using var thief = NewBrowser(_api!);
        Assert.Equal("ended", await SendAnswerAsync(thief, answer));
        await AskAsync(thief);
        Assert.Equal("refused", await SendAnswerAsync(thief, answer));

        Assert.Equal("signed-in", await SendAnswerAsync(other, answer));
        Assert.Equal("ended", await SendAnswerAsync(other, answer));

        // A question for one of the two can't be used for the other.
        await AskForNewAsync(_browser, learner);
        Assert.Equal("ended", await SendAnswerAsync(_browser, answer));
    }

    [PostgresFact]
    public async Task WhoeverKeptTheCookieAndTheAnswerCannotUseThemAgain()
    {
        _phone.CountsUses = false;
        var learner = await SignInWithGoogleAsync(_browser);
        var (toAdd, cookieToAdd) = await AskAndCopyCookieAsync($"/api/account/passkeys/new?learner={learner}");
        var made = _phone.Make(toAdd);
        Assert.Equal("added", await SendNewAsync(_browser, learner, made));
        var (question, cookie) = await AskAndCopyCookieAsync("/api/account/passkeys/question");
        var answer = _phone.Answer(question);

        Assert.Equal("signed-in", await SendAsync(_browser, "/api/account/passkeys/sign-in", answer));
        Assert.Equal("refused", await SendAsync(_browser, "/api/account/passkeys/sign-in", answer, cookie));

        using var removed = await _browser.DeleteAsync($"/api/account/passkeys/{_phone.Id}?learner={learner}");
        Assert.Equal("refused", await SendAsync(_browser, $"/api/account/passkeys?learner={learner}", made, cookieToAdd));
        Assert.Equal("[]", await _browser.GetStringAsync("/api/account/passkeys"));
    }

    [PostgresFact]
    public async Task TheLowerCountOfTwoSignInsAtOnceIsRefused()
    {
        var learner = await SignInWithGoogleAsync(_browser);
        await AddAsync(_browser, learner, _phone);
        using var first = NewBrowser(_api!);
        using var second = NewBrowser(_api!);
        var lower = _phone.Answer(await AskAsync(second));
        var higher = _phone.Answer(await AskAsync(first));
        await using var source = NpgsqlDataSource.Create(_released.Database.ConnectionString);
        await using var busy = await source.OpenConnectionAsync();
        await using var transaction = await busy.BeginTransactionAsync();
        await using var wait = new NpgsqlCommand(
            $"SELECT 1 FROM progress.learners WHERE id = '{learner}' FOR UPDATE", busy);
        await wait.ExecuteNonQueryAsync();

        // Both are right so far, and wait for the learner in this order.
        var one = SendAnswerAsync(first, higher);
        await Task.Delay(500);
        var other = SendAnswerAsync(second, lower);
        await Task.Delay(500);
        await transaction.CommitAsync();

        Assert.Equal(("signed-in", "refused"), (await one, await other));
    }

    [PostgresFact]
    public async Task ItIsAddedToTheAccountThatTheQuestionWasFor()
    {
        var question = await AskForNewAsync(_browser, await SignInWithGoogleAsync(_browser));
        var jonas = await SignInWithGoogleAsync(_browser);

        Assert.Equal("refused", await SendNewAsync(_browser, jonas, _phone.Make(question)));
        Assert.Empty(_emails.Passkeys);
    }

    [PostgresFact]
    public async Task OnlyTheOwnerAddsAndRemovesPasskeys()
    {
        var learner = await SignInWithGoogleAsync(_browser);
        await AddAsync(_browser, learner, _phone);
        using var guest = NewBrowser(_api!);

        foreach (var (browser, whose, expected) in ((HttpClient, string, HttpStatusCode)[])
        [
            (guest, learner, HttpStatusCode.Unauthorized),
            (_browser, Guid.NewGuid().ToString(), HttpStatusCode.Conflict),
        ])
        {
            using var ask = await browser.PostAsync($"/api/account/passkeys/new?learner={whose}", content: null);
            using var add = await browser.PostAsJsonAsync($"/api/account/passkeys?learner={whose}", new { credential = new { } });
            using var remove = await browser.DeleteAsync($"/api/account/passkeys/{_phone.Id}?learner={whose}");
            Assert.Equal([expected, expected, expected], [ask.StatusCode, add.StatusCode, remove.StatusCode]);
        }

        using var list = await guest.GetAsync("/api/account/passkeys");
        Assert.Equal(HttpStatusCode.Unauthorized, list.StatusCode);
        Assert.Equal("signed-in", await SignInAsync(guest, _phone));
    }

    [PostgresFact]
    public async Task APasskeyIsOfferedUntilTheOwnerAnswers()
    {
        Assert.False(await IsOfferDueAsync(_browser));
        var learner = await SignInWithGoogleAsync(_browser);
        Assert.True(await IsOfferDueAsync(_browser));
        using var guest = NewBrowser(_api!);
        using var nobody = await guest.PostAsync($"/api/account/offer?learner={learner}", content: null);
        using var someoneElse = await _browser.PostAsync($"/api/account/offer?learner={Guid.NewGuid()}", content: null);
        Assert.Equal((HttpStatusCode.Unauthorized, HttpStatusCode.Conflict), (nobody.StatusCode, someoneElse.StatusCode));
        Assert.True(await IsOfferDueAsync(_browser));

        using var answered = await _browser.PostAsync($"/api/account/offer?learner={learner}", content: null);

        Assert.Equal(HttpStatusCode.NoContent, answered.StatusCode);
        Assert.False(await IsOfferDueAsync(_browser));
    }

    [PostgresFact]
    public async Task SomeoneWhoAddedAPasskeyHasAnsweredToo()
    {
        var learner = await SignInWithGoogleAsync(_browser);
        await AddAsync(_browser, learner, _phone);
        Assert.False(await IsOfferDueAsync(_browser));

        var passkeys = await _browser.GetFromJsonAsync<JsonElement>("/api/account/passkeys");
        var id = passkeys[0].GetProperty("id").GetString();
        using var removed = await _browser.DeleteAsync($"/api/account/passkeys/{id}?learner={learner}");

        Assert.Equal(HttpStatusCode.NoContent, removed.StatusCode);
        Assert.False(await IsOfferDueAsync(_browser));
    }

    [PostgresFact]
    public async Task ItBringsBackADeletedAccount()
    {
        var learner = await SignInWithGoogleAsync(_browser);
        await AddAsync(_browser, learner, _phone);
        using var deleted = await _browser.DeleteAsync($"/api/account?learner={learner}");
        Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);

        Assert.Equal("signed-in", await SignInAsync(_browser, _phone));

        Assert.Equal(learner, (await ReadAccountAsync(_browser)).GetProperty("learner").GetString());
        Assert.False(await _released.Database.QueryAsync<bool>(
            $"SELECT deleted_at IS NOT NULL FROM progress.learners WHERE id = '{learner}'"));
    }

    [PostgresFact]
    public async Task APasskeyThatIsRemovedDuringTheSignInIsRefused()
    {
        var learner = await SignInWithGoogleAsync(_browser);
        await AddAsync(_browser, learner, _phone);
        await using var source = NpgsqlDataSource.Create(_released.Database.ConnectionString);
        await using var removing = await source.OpenConnectionAsync();
        await using var transaction = await removing.BeginTransactionAsync();
        await using var remove = new NpgsqlCommand(
            $"""
            SELECT 1 FROM progress.learners WHERE id = '{learner}' FOR UPDATE;
            DELETE FROM accounts.passkeys;
            """,
            removing);
        await remove.ExecuteNonQueryAsync();

        // It has found the passkey already, and waits for the learner.
        using var other = NewBrowser(_api!);
        var signingIn = SignInAsync(other, _phone);
        await Task.Delay(500);
        Assert.False(signingIn.IsCompleted);
        await transaction.CommitAsync();

        Assert.Equal("refused", await signingIn);
    }

    [PostgresFact]
    public async Task AnAccountCannotFillTheDatabase()
    {
        var learner = await SignInWithGoogleAsync(_browser);
        for (var count = 0; count < IPasskeyStore.Limit; count++)
        {
            using var device = new FakeDevice();
            Assert.Equal("added", await AddAsync(_browser, learner, device));
        }

        Assert.Equal("too-many", await AddAsync(_browser, learner, _phone));
        Assert.Equal(IPasskeyStore.Limit, _emails.Passkeys.Count);
    }

    [PostgresFact]
    public async Task OnlineItNeedsTheCertificateForTheCookies()
    {
        using var online = _api!.WithWebHostBuilder(host => host.UseEnvironment("Production"));
        using var browser = NewBrowser(online);
        using var response = await browser.PostAsync("/api/account/passkeys/question", content: null);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Equal("[]", (await ReadAccountAsync(browser)).GetProperty("offered").GetRawText());
        Assert.Contains("passkey", (await ReadAccountAsync(_browser)).GetProperty("offered").GetRawText(), StringComparison.Ordinal);
    }

    [PostgresFact]
    public async Task WithoutTheCertificateNoQuestionFromBeforeCanBeAnswered()
    {
        var signedIn = await FakeGoogle.SignInAndCopyCookieAsync(_browser, FakeGoogle.NewPerson());
        var learner = (await ReadAccountAsync(_browser)).GetProperty("learner").GetString()!;
        await AddAsync(_browser, learner, _phone);
        using var computer = new FakeDevice();
        var (toAdd, cookieToAdd) = await AskAndCopyCookieAsync($"/api/account/passkeys/new?learner={learner}");
        var (question, cookie) = await AskAndCopyCookieAsync("/api/account/passkeys/question");
        using var online = _api!.WithWebHostBuilder(host => host.UseEnvironment("Production"));
        using var browser = NewBrowser(online);

        Assert.Equal("ended", await SendAsync(
            browser, $"/api/account/passkeys?learner={learner}", computer.Make(toAdd), $"{signedIn}; {cookieToAdd}"));
        Assert.Equal("ended", await SendAsync(browser, "/api/account/passkeys/sign-in", _phone.Answer(question), cookie));
        Assert.Single(_emails.Passkeys);
    }

    private static HttpClient NewBrowser(WebApplicationFactory<Program> api) =>
        api.CreateClient(new WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri("https://localhost"),
            AllowAutoRedirect = false,
        });

    private static Task<JsonElement> ReadAccountAsync(HttpClient browser) =>
        browser.GetFromJsonAsync<JsonElement>("/api/account");

    private static async Task<bool> IsOfferDueAsync(HttpClient browser) =>
        (await ReadAccountAsync(browser)).GetProperty("isOfferDue").GetBoolean();

    private static async Task<string> SignInWithGoogleAsync(HttpClient browser)
    {
        await FakeGoogle.SignInAsync(browser, FakeGoogle.NewPerson());
        return (await ReadAccountAsync(browser)).GetProperty("learner").GetString()!;
    }

    private static Task<JsonElement> AskForNewAsync(HttpClient browser, string learner) =>
        ReadQuestionAsync(browser, $"/api/account/passkeys/new?learner={learner}");

    private static Task<JsonElement> AskAsync(HttpClient browser) =>
        ReadQuestionAsync(browser, "/api/account/passkeys/question");

    private static async Task<JsonElement> ReadQuestionAsync(HttpClient browser, string url)
    {
        using var response = await browser.PostAsync(url, content: null);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("options");
    }

    private static async Task<string?> AddAsync(HttpClient browser, string learner, FakeDevice device) =>
        await SendNewAsync(browser, learner, device.Make(await AskForNewAsync(browser, learner)));

    private static Task<string?> SendNewAsync(HttpClient browser, string learner, JsonObject credential) =>
        SendAsync(browser, $"/api/account/passkeys?learner={learner}", credential);

    private static async Task<string?> SignInAsync(
        HttpClient browser, FakeDevice device, Action<JsonObject>? change = null)
    {
        var answer = device.Answer(await AskAsync(browser));
        change?.Invoke(answer);
        return await SendAnswerAsync(browser, answer);
    }

    private static Task<string?> SendAnswerAsync(HttpClient browser, JsonObject credential) =>
        SendAsync(browser, "/api/account/passkeys/sign-in", credential);

    /// <summary>With the cookie that the browser gets for the question, like someone who can read them on that computer.</summary>
    private async Task<(JsonElement Question, string Cookie)> AskAndCopyCookieAsync(string url)
    {
        using var response = await _browser.PostAsync(url, content: null);
        var cookie = Assert.Single(response.Headers.GetValues("Set-Cookie")).Split(';')[0];
        return ((await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("options"), cookie);
    }

    /// <param name="cookie">Sent besides the browser's own.</param>
    private static async Task<string?> SendAsync(
        HttpClient browser, string url, JsonObject credential, string? cookie = null)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, url) { Content = JsonContent.Create(new { credential }) };
        if (cookie is not null)
        {
            request.Headers.Add("Cookie", cookie);
        }

        using var response = await browser.SendAsync(request);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("result").GetString();
    }
}
