using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Gandrius.Api.Tests.Course;
using Gandrius.Application.Accounts;
using Gandrius.Tests.Support;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;

namespace Gandrius.Api.Tests.Accounts;

public sealed class TwoStepEndpointsTests : IClassFixture<ReleasedCourse>, IDisposable
{
    private const string Url = "/api/account/two-step";

    private readonly ReleasedCourse _released;
    private readonly FakeEmails _emails = new();
    private readonly WebApplicationFactory<Program>? _api;
    private readonly HttpClient _browser = new();
    private readonly string _ona = FakeGoogle.NewPerson();

    public TwoStepEndpointsTests(ReleasedCourse released)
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
        _browser.Dispose();
        _api?.Dispose();
    }

    [PostgresFact]
    public async Task GoogleAloneIsNotEnoughOnceItIsOn()
    {
        var (learner, app, _) = await SwitchOnAsync();
        Assert.True(await IsAsync(_browser, "hasTwoSteps"));
        using var other = NewBrowser(_api!);

        await FakeGoogle.SignInAsync(other, _ona);

        var before = await ReadAccountAsync(other);
        Assert.True(before.GetProperty("needsSecondStep").GetBoolean());
        Assert.Null(before.GetProperty("learner").GetString());
        Assert.Equal("wrong", await FinishAsync(other, app.ShowWrong()));

        // As the app writes it.
        Assert.Equal("signed-in", await FinishAsync(other, app.Show(1).Insert(3, " ")));
        var after = await ReadAccountAsync(other);
        Assert.Equal(learner, after.GetProperty("learner").GetString());
        Assert.True(after.GetProperty("hasJustSignedIn").GetBoolean());
        Assert.False(after.GetProperty("needsSecondStep").GetBoolean());
        Assert.Equal("ended", await FinishAsync(other, app.Show(-1)));
    }

    [PostgresFact]
    public async Task AnEmailedCodeAloneIsNotEnoughEither()
    {
        var (learner, app, _) = await SwitchOnAsync();
        var address = $"{Guid.NewGuid():N}@example.com";
        await SendCodeAsync(_browser, address);
        using var added = await _browser.PostAsJsonAsync(
            $"/api/account/code/add?learner={learner}", new { email = address, code = _emails.Codes[^1] });
        Assert.Equal("added", await ReadResultAsync(added));
        using var other = NewBrowser(_api!);
        await _released.Database.ExecuteAsync("UPDATE accounts.email_codes SET created_at = created_at - interval '2 minutes'");
        await SendCodeAsync(other, address);

        using var response = await other.PostAsJsonAsync("/api/account/code/check", new { email = address, code = _emails.Codes[^1] });

        Assert.Equal("second-step", await ReadResultAsync(response));
        Assert.Null((await ReadAccountAsync(other)).GetProperty("learner").GetString());
        Assert.Equal("signed-in", await FinishAsync(other, app.Show(1)));
        Assert.Equal(learner, (await ReadAccountAsync(other)).GetProperty("learner").GetString());
    }

    [PostgresFact]
    public async Task GoogleIsOnlyAddedByItsAddressAfterTheSecondStep()
    {
        var (learner, app, _) = await SwitchOnAsync();
        var address = $"{Guid.NewGuid():N}@example.com";
        await _released.Database.ExecuteAsync(
            $"""
            UPDATE accounts.logins SET login_provider = 'email', provider_key = '{address}'
            WHERE user_id = (SELECT id FROM accounts.users WHERE learner_id = '{learner}')
            """);
        var logins = $"SELECT count(*) FROM accounts.logins JOIN accounts.users u ON u.id = user_id WHERE learner_id = '{learner}'";
        using var other = NewBrowser(_api!);

        await FakeGoogle.SignInAsync(other, FakeGoogle.NewColleague(address));

        Assert.True(await IsAsync(other, "needsSecondStep"));
        Assert.Equal("wrong", await FinishAsync(other, app.ShowWrong()));
        Assert.Equal(1, await _released.Database.QueryAsync<long>(logins));
        Assert.Empty(_emails.Added);

        Assert.Equal("signed-in", await FinishAsync(other, app.Show(1)));
        Assert.Equal(learner, (await ReadAccountAsync(other)).GetProperty("learner").GetString());
        Assert.Equal(2, await _released.Database.QueryAsync<long>(logins));
        Assert.Equal((address, "Google"), Assert.Single(_emails.Added.Select(each => (each.To, each.Way))));
    }

    [PostgresFact]
    public async Task APasskeyIsEnoughByItself()
    {
        var (learner, _, _) = await SwitchOnAsync();
        using var phone = new FakeDevice();
        using var toAdd = await _browser.PostAsync($"/api/account/passkeys/new?learner={learner}", content: null);
        using var added = await _browser.PostAsJsonAsync(
            $"/api/account/passkeys?learner={learner}", new { credential = phone.Make(await ReadOptionsAsync(toAdd)) });
        Assert.Equal("added", await ReadResultAsync(added));
        using var other = NewBrowser(_api!);
        await FakeGoogle.SignInAsync(other, _ona);

        using var question = await other.PostAsync("/api/account/passkeys/question", content: null);
        using var signedIn = await other.PostAsJsonAsync(
            "/api/account/passkeys/sign-in", new { credential = phone.Answer(await ReadOptionsAsync(question)) });

        Assert.Equal("signed-in", await ReadResultAsync(signedIn));
        Assert.False(await IsAsync(other, "needsSecondStep"));
    }

    [PostgresFact]
    public async Task OnlySigningInWithTheSecondStepIsStrong()
    {
        var (learner, app, _) = await SwitchOnAsync();

        // Whoever got in with Google alone can switch it on.
        Assert.False((await SignInReader.ReadAsync(_browser))!.IsStrong);
        using var other = await StartToSignInAsync();
        Assert.Null(await SignInReader.ReadAsync(other));

        Assert.Equal("signed-in", await FinishAsync(other, app.Show(1)));
        var before = await SignInReader.ReadAsync(other);
        Assert.True(before!.IsStrong);

        // It makes a new cookie, which has to say the same.
        using var off = await other.DeleteAsync($"{Url}?learner={learner}");
        Assert.Equal(HttpStatusCode.NoContent, off.StatusCode);
        Assert.Equal(before, await SignInReader.ReadAsync(other));
    }

    [PostgresFact]
    public async Task WithoutACheckASignInIsNotStrong()
    {
        var (learner, app, _) = await SwitchOnAsync();
        using var other = await StartToSignInAsync();
        using var off = await _browser.DeleteAsync($"{Url}?learner={learner}");
        Assert.Equal(HttpStatusCode.NoContent, off.StatusCode);

        // Nobody asks for the code any more, so any will do.
        Assert.Equal("signed-in", await FinishAsync(other, app.ShowWrong()));

        Assert.False((await SignInReader.ReadAsync(other))!.IsStrong);
    }

    [PostgresFact]
    public async Task ACodeFromTheAppWorksOnce()
    {
        var (_, app, _) = await SwitchOnAsync();
        using var first = await StartToSignInAsync();
        using var second = await StartToSignInAsync();

        // The one that switched it on.
        Assert.Equal("wrong", await FinishAsync(first, app.Shown!));
        var code = app.Show(1);
        Assert.Equal("signed-in", await FinishAsync(first, code));
        Assert.Equal("wrong", await FinishAsync(second, code));

        // Read as a number, it's the same.
        Assert.Equal("wrong", await FinishAsync(second, $"0{code}"));
    }

    [PostgresFact]
    public async Task ARecoveryCodeWorksOnceAndTheOwnerHearsAboutIt()
    {
        var (_, _, codes) = await SwitchOnAsync();
        Assert.Equal(10, codes.Distinct().Count());
        using var first = await StartToSignInAsync();
        using var second = await StartToSignInAsync();

        // As people type it.
        var typed = codes[0].Replace('-', ' ').ToLowerInvariant();
        Assert.Equal("signed-in", await FinishAsync(first, typed));

        Assert.Equal(("ona@example.com", 9), Assert.Single(_emails.RecoveryCodes));
        Assert.Equal("wrong", await FinishAsync(second, typed));
        Assert.Equal("signed-in", await FinishAsync(second, codes[1]));
        Assert.Equal(8, _emails.RecoveryCodes[^1].Left);
    }

    [PostgresFact]
    public async Task FiveWrongCodesLockItForAnHour()
    {
        var (learner, app, codes) = await SwitchOnAsync();
        using var thief = await StartToSignInAsync();

        // At the same time, so that nobody gets more tries by being quick.
        var tries = await Task.WhenAll(Enumerable.Range(0, 8).Select(_ => FinishAsync(thief, app.ShowWrong())));

        Assert.Equal(4, tries.Count(each => each == "wrong"));
        Assert.Equal(4, tries.Count(each => each == "locked"));
        using var other = await StartToSignInAsync();
        Assert.Equal("locked", await FinishAsync(other, app.Show()));
        Assert.Equal("locked", await FinishAsync(other, codes[0]));

        // The owner is still signed in where they were.
        Assert.Equal(learner, (await ReadAccountAsync(_browser)).GetProperty("learner").GetString());
        await _released.Database.ExecuteAsync("UPDATE accounts.users SET lockout_end = now() - interval '1 second'");
        Assert.Equal("signed-in", await FinishAsync(other, app.Show(1)));
    }

    [PostgresFact]
    public async Task TheFirstStepAloneChangesNothing()
    {
        var (learner, app, _) = await SwitchOnAsync();
        using var deleted = await _browser.DeleteAsync($"/api/account?learner={learner}");
        Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);
        var isDeleted = $"SELECT deleted_at IS NOT NULL FROM progress.learners WHERE id = '{learner}'";

        await FakeGoogle.SignInAsync(_browser, _ona);
        Assert.Equal("wrong", await FinishAsync(_browser, app.ShowWrong()));
        Assert.True(await _released.Database.QueryAsync<bool>(isDeleted));

        Assert.Equal("signed-in", await FinishAsync(_browser, app.Show(1)));
        Assert.False(await _released.Database.QueryAsync<bool>(isDeleted));
    }

    [PostgresFact]
    public async Task ItIsOnOnlyAfterTheAppHasShownACode()
    {
        var learner = await SignInAsync(_browser);
        using var started = await _browser.PostAsync($"{Url}/new?learner={learner}", content: null);
        var made = await started.Content.ReadFromJsonAsync<JsonElement>();
        var secret = made.GetProperty("secret").GetString()!;
        Assert.Equal(
            $"otpauth://totp/Gandrius:ona%40example.com?secret={secret}&issuer=Gandrius&digits=6&period=30",
            made.GetProperty("uri").GetString());

        using var wrong = await _browser.PostAsJsonAsync($"{Url}?learner={learner}", new { code = new FakeApp(secret).ShowWrong(), secret });
        Assert.Equal("wrong", await ReadResultAsync(wrong));

        Assert.False(await IsAsync(_browser, "hasTwoSteps"));
        using var other = NewBrowser(_api!);
        Assert.Equal(learner, await SignInAsync(other));
    }

    [PostgresFact]
    public async Task ATabWithAnOldSecretHearsThatItWasReplaced()
    {
        var learner = await SignInAsync(_browser);
        var old = await StartAsync();
        var current = await StartAsync();

        Assert.Equal("replaced", await SendAsync(new { code = new FakeApp(old).Show(), secret = old }));
        Assert.Equal("wrong", await SendAsync(new { code = new FakeApp(current).ShowWrong(), secret = current }));

        // They looked at the other tab for the code.
        Assert.Equal("on", await SendAsync(new { code = new FakeApp(current).Show(), secret = old }));

        async Task<string> StartAsync()
        {
            using var started = await _browser.PostAsync($"{Url}/new?learner={learner}", content: null);
            return (await started.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("secret").GetString()!;
        }

        async Task<string?> SendAsync(object body)
        {
            using var response = await _browser.PostAsJsonAsync($"{Url}?learner={learner}", body);
            return await ReadResultAsync(response);
        }
    }

    [PostgresFact]
    public async Task SwitchingItOnOrOffSignsOutEveryOtherBrowser()
    {
        using var other = NewBrowser(_api!);
        await SignInAsync(other);
        var (learner, _, _) = await SwitchOnAsync();
        Assert.Null((await ReadAccountAsync(other)).GetProperty("learner").GetString());

        using var again = await _browser.PostAsync($"{Url}/new?learner={learner}", content: null);
        Assert.Equal(HttpStatusCode.Conflict, again.StatusCode);
        using var off = await _browser.DeleteAsync($"{Url}?learner={learner}");
        using var offAgain = await _browser.DeleteAsync($"{Url}?learner={learner}");

        Assert.Equal((HttpStatusCode.NoContent, HttpStatusCode.NoContent), (off.StatusCode, offAgain.StatusCode));
        Assert.Equal("ona@example.com", Assert.Single(_emails.TwoStepsOff));
        Assert.True(await IsAsync(_browser, "hasJustSignedIn"));
        Assert.False(await IsAsync(_browser, "hasTwoSteps"));
        Assert.Equal(learner, await SignInAsync(other));
        Assert.Equal(0, await _released.Database.QueryAsync<long>(
            $"SELECT count(*) FROM accounts.tokens t JOIN accounts.users u ON u.id = t.user_id WHERE u.learner_id = '{learner}'"));
    }

    [PostgresFact]
    public async Task ACopyOfTheDatabaseDoesNotHaveTheSecrets()
    {
        var (learner, app, codes) = await SwitchOnAsync();

        var saved = await _released.Database.QueryAsync<string>(
            $"SELECT string_agg(t.value, ' ') FROM accounts.tokens t JOIN accounts.users u ON u.id = t.user_id WHERE u.learner_id = '{learner}'");

        Assert.All([app.Secret, .. codes], secret => Assert.DoesNotContain(secret, saved, StringComparison.Ordinal));
    }

    [PostgresFact]
    public async Task OnlyTheOwnerSwitchesIt()
    {
        var learner = await SignInAsync(_browser);
        using var guest = NewBrowser(_api!);

        foreach (var (browser, whose, expected) in ((HttpClient, string, HttpStatusCode)[])
        [
            (guest, learner, HttpStatusCode.Unauthorized),
            (_browser, Guid.NewGuid().ToString(), HttpStatusCode.Conflict),
        ])
        {
            using var start = await browser.PostAsync($"{Url}/new?learner={whose}", content: null);
            using var on = await browser.PostAsJsonAsync($"{Url}?learner={whose}", new { code = "012345", secret = "JBSWY3DPEHPK3PXP" });
            using var off = await browser.DeleteAsync($"{Url}?learner={whose}");
            Assert.Equal([expected, expected, expected], [start.StatusCode, on.StatusCode, off.StatusCode]);
        }

        Assert.Equal("ended", await FinishAsync(guest, "012345"));
    }

    [PostgresFact]
    public async Task SomeoneWhoWasErasedMeanwhileGetsNoNewAccount()
    {
        var (learner, app, _) = await SwitchOnAsync();
        using var other = await StartToSignInAsync();
        using (var scope = _api!.Services.CreateScope())
        {
            await scope.ServiceProvider.GetRequiredService<IAccountStore>()
                .EraseAsync(Guid.Parse(learner), DateTimeOffset.UtcNow, CancellationToken.None);
        }

        Assert.Equal("ended", await FinishAsync(other, app.Show()));
        Assert.Null((await ReadAccountAsync(other)).GetProperty("learner").GetString());
    }

    [PostgresFact]
    public async Task WithoutTheCertificateNothingFromBeforeCounts()
    {
        var (_, app, _) = await SwitchOnAsync();
        using var other = NewBrowser(_api!);
        var firstStep = await FakeGoogle.SignInAndCopyCookieAsync(other, _ona, "__Host-second-step");
        var signedIn = await FakeGoogle.SignInAndCopyCookieAsync(other, FakeGoogle.NewPerson());
        var learner = (await ReadAccountAsync(other)).GetProperty("learner").GetString();
        using var online = _api!.WithWebHostBuilder(host => host.UseEnvironment("Production"));
        using var browser = NewBrowser(online);

        foreach (var (method, url, cookie, expected) in ((HttpMethod, string, string, HttpStatusCode)[])
        [
            (HttpMethod.Post, "/api/account/second-step", firstStep, HttpStatusCode.OK),
            (HttpMethod.Post, $"{Url}/new?learner={learner}", signedIn, HttpStatusCode.NotFound),
            (HttpMethod.Post, $"{Url}?learner={learner}", signedIn, HttpStatusCode.NotFound),
            (HttpMethod.Delete, $"{Url}?learner={learner}", signedIn, HttpStatusCode.NotFound),
        ])
        {
            using var request = new HttpRequestMessage(method, url) { Content = JsonContent.Create(new { code = app.Show(1), secret = "JBSWY3DPEHPK3PXP" }) };
            request.Headers.Add("Cookie", cookie);
            using var response = await browser.SendAsync(request);
            Assert.Equal(expected, response.StatusCode);
            if (expected == HttpStatusCode.OK)
            {
                Assert.Equal("ended", await ReadResultAsync(response));
            }
        }
    }

    /// <summary>
    /// A browser leaves out the cookie of a sign-in that wasn't finished when it comes back from another site.
    /// </summary>
    [PostgresFact]
    public async Task ComingBackFromGoogleEndsAnotherSignInWithoutSeeingIt()
    {
        using var browser = NewBrowser(_api!);
        var state = await FakeGoogle.AskAsync(browser, "/");

        using var response = await browser.GetAsync(
            $"/api/account/google/callback?code={Uri.EscapeDataString(FakeGoogle.NewPerson())}&state={state}");

        var cookie = Assert.Single(
            response.Headers.GetValues("Set-Cookie"),
            cookie => cookie.StartsWith("__Host-second-step=;", StringComparison.Ordinal));
        Assert.Contains("expires=Thu, 01 Jan 1970", cookie, StringComparison.Ordinal);
        Assert.DoesNotContain("max-age", cookie, StringComparison.Ordinal);
    }

    private static HttpClient NewBrowser(WebApplicationFactory<Program> api) =>
        api.CreateClient(new WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri("https://localhost"),
            AllowAutoRedirect = false,
        });

    private static Task<JsonElement> ReadAccountAsync(HttpClient browser) =>
        browser.GetFromJsonAsync<JsonElement>("/api/account");

    private static async Task<bool> IsAsync(HttpClient browser, string what) =>
        (await ReadAccountAsync(browser)).GetProperty(what).GetBoolean();

    private static async Task<string?> ReadResultAsync(HttpResponseMessage response)
    {
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("result").GetString();
    }

    private static async Task<JsonElement> ReadOptionsAsync(HttpResponseMessage response) =>
        (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("options");

    private static async Task SendCodeAsync(HttpClient browser, string address)
    {
        using var response = await browser.PostAsJsonAsync("/api/account/code", new { email = address });
        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
    }

    private static async Task<string?> FinishAsync(HttpClient browser, string code)
    {
        using var response = await browser.PostAsJsonAsync("/api/account/second-step", new { code });
        return await ReadResultAsync(response);
    }

    private async Task<string> SignInAsync(HttpClient browser)
    {
        await FakeGoogle.SignInAsync(browser, _ona);
        return (await ReadAccountAsync(browser)).GetProperty("learner").GetString()!;
    }

    /// <summary>A browser that has done the first step.</summary>
    private async Task<HttpClient> StartToSignInAsync()
    {
        var browser = NewBrowser(_api!);
        await FakeGoogle.SignInAsync(browser, _ona);
        Assert.True(await IsAsync(browser, "needsSecondStep"));
        return browser;
    }

    private async Task<(string Learner, FakeApp App, string[] Codes)> SwitchOnAsync()
    {
        var learner = await SignInAsync(_browser);
        using var started = await _browser.PostAsync($"{Url}/new?learner={learner}", content: null);
        var secret = (await started.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("secret").GetString()!;
        var app = new FakeApp(secret);
        using var response = await _browser.PostAsJsonAsync($"{Url}?learner={learner}", new { code = app.Shown = app.Show(), secret });
        var on = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("on", on.GetProperty("result").GetString());
        return (learner, app, [.. on.GetProperty("recoveryCodes").EnumerateArray().Select(code => code.GetString()!)]);
    }
}
