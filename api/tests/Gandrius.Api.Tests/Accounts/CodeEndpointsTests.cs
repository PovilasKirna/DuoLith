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

public sealed class CodeEndpointsTests : IClassFixture<ReleasedCourse>, IDisposable
{
    private readonly ReleasedCourse _released;
    private readonly FakeEmails _emails = new();
    private readonly WebApplicationFactory<Program>? _api;
    private readonly HttpClient _browser = new();

    // Every test has an address of its own, because each gets only one code a minute.
    private readonly string _address = $"{Guid.NewGuid():N}@example.com";

    public CodeEndpointsTests(ReleasedCourse released)
    {
        _released = released;
        if (TestDatabase.IsAvailable)
        {
            _api = released.Api.WithWebHostBuilder(host => host.ConfigureTestServices(
                services => services.AddSingleton<IAccountEmails>(_emails)));
            _browser = NewBrowser(_api);
        }
    }

    public void Dispose()
    {
        _browser.Dispose();
        _api?.Dispose();
    }

    [PostgresFact]
    public async Task SomeoneNewSignsInWithACode()
    {
        using var sent = await SendAsync(_address.ToUpperInvariant());

        Assert.Equal(HttpStatusCode.NoContent, sent.StatusCode);
        Assert.Matches(
            "^__Host-code=[^;]{43}; max-age=600; path=/; secure; samesite=strict; httponly$",
            Assert.Single(sent.Headers.GetValues("Set-Cookie")));
        Assert.Equal("""{"result":"no-account","triesLeft":null}""", await CheckAsync(_browser));
        Assert.Null((await ReadAccountAsync(_browser)).GetProperty("learner").GetString());

        Assert.Equal("""{"result":"signed-in","triesLeft":null}""", await CheckAsync(_browser, mayCreate: true));
        var account = await ReadAccountAsync(_browser);
        Assert.NotNull(account.GetProperty("learner").GetString());
        Assert.Equal(
            $$"""[{"way":"email","address":"{{_address}}"}]""", account.GetProperty("waysToSignIn").GetRawText());

        // The code and its cookie are gone. Deleting needs a sign-in from the last ten minutes, and this is one.
        Assert.Equal("""{"result":"ended","triesLeft":null}""", await CheckAsync(_browser));
        var url = $"/api/account?learner={account.GetProperty("learner").GetString()}";
        _browser.DefaultRequestHeaders.Add("User-Agent", "Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Firefox/140.0");
        using var someoneElses = await _browser.DeleteAsync($"/api/account?learner={Guid.NewGuid()}");
        Assert.Empty(_emails.Deleted);
        using var deleted = await _browser.DeleteAsync(url);
        Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);
        Assert.Equal((_address, "Firefox on Linux"), Assert.Single(_emails.Deleted));
        using var again = await _browser.DeleteAsync(url);
        Assert.Equal(HttpStatusCode.Unauthorized, again.StatusCode);
        Assert.Single(_emails.Deleted);
    }

    [PostgresFact]
    public async Task OnlyANewAccountIsWelcomed()
    {
        using var sent = await SendAsync(_address);
        await CheckAsync(_browser);
        Assert.Empty(_emails.Welcomes);

        // When the email can't be sent, they are signed in all the same.
        _emails.IsBroken = true;
        Assert.Equal("""{"result":"signed-in","triesLeft":null}""", await CheckAsync(_browser, mayCreate: true));
        Assert.NotNull((await ReadAccountAsync(_browser)).GetProperty("learner").GetString());
        Assert.Equal(_address, Assert.Single(_emails.Welcomes));
    }

    [PostgresFact]
    public async Task AnAccountGetsAnAddressToo()
    {
        using var google = FakeGoogle.AddTo(_api!);
        using var browser = NewBrowser(google);
        var learner = await SignInWithGoogleAsync(browser);
        using var sent = await browser.PostAsJsonAsync("/api/account/code", new { email = _address });

        Assert.Equal("""{"result":"wrong","triesLeft":4}""", await AddAsync(browser, learner, code: "none"));
        using var someoneElses = await SendAddAsync(browser, Guid.NewGuid().ToString(), _emails.Codes[^1]);
        Assert.Equal(HttpStatusCode.Conflict, someoneElses.StatusCode);
        Assert.Empty(_emails.Added);

        browser.DefaultRequestHeaders.Add("User-Agent", "Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Firefox/140.0");
        Assert.Equal("""{"result":"added","triesLeft":null}""", await AddAsync(browser, learner));

        Assert.Equal(
            [(_address, _address, "Firefox on Linux"), ("ona@example.com", _address, "Firefox on Linux")], _emails.Added);
        Assert.Equal("""{"result":"ended","triesLeft":null}""", await AddAsync(browser, learner));
        Assert.Equal(2, _emails.Added.Count);
        Assert.Equal(
            $$"""[{"way":"email","address":"{{_address}}"},{"way":"google","address":"ona@example.com"}]""",
            (await ReadAccountAsync(browser)).GetProperty("waysToSignIn").GetRawText());
    }

    [PostgresFact]
    public async Task AnAddressWithAnAccountOfItsOwnIsNotAdded()
    {
        using var sent = await SendAsync(_address);
        await CheckAsync(_browser, mayCreate: true);
        await _released.Database.ExecuteAsync("UPDATE accounts.email_codes SET created_at = created_at - interval '2 minutes'");
        using var google = FakeGoogle.AddTo(_api!);
        using var browser = NewBrowser(google);
        var learner = await SignInWithGoogleAsync(browser);
        using var again = await browser.PostAsJsonAsync("/api/account/code", new { email = _address });
        Assert.Equal(HttpStatusCode.NoContent, again.StatusCode);

        Assert.Equal("""{"result":"taken","triesLeft":null}""", await AddAsync(browser, learner));
        Assert.Empty(_emails.Added);
    }

    /// <summary>Google runs the mailbox, or knows the company that does. It isn't sure about any other address.</summary>
    [PostgresTheory]
    [InlineData("gmail.com", false, true)]
    [InlineData("example.com", true, true)]
    [InlineData("example.com", false, false)]
    public async Task ACodeOpensTheAccountThatGoogleMadeWithTheSameAddress(string domain, bool isColleague, bool isSame)
    {
        var address = $"{Guid.NewGuid():N}@{domain}";
        using var google = FakeGoogle.AddTo(_api!);
        using var laptop = NewBrowser(google);
        await FakeGoogle.SignInAsync(laptop, isColleague ? FakeGoogle.NewColleague(address) : FakeGoogle.NewPerson(address));
        var learner = (await ReadAccountAsync(laptop)).GetProperty("learner").GetString();

        using var sent = await SendAsync(address);
        using var response = await _browser.PostAsJsonAsync(
            "/api/account/code/check", new { email = address, code = _emails.Codes[^1] });

        Assert.Equal(
            isSame ? """{"result":"signed-in","triesLeft":null}""" : """{"result":"no-account","triesLeft":null}""",
            await response.Content.ReadAsStringAsync());
        Assert.Equal(isSame ? learner : null, (await ReadAccountAsync(_browser)).GetProperty("learner").GetString());
    }

    [PostgresFact]
    public async Task GoogleOpensTheAccountWithTheSameAddressAndTheOwnerHearsAboutIt()
    {
        using var sent = await SendAsync(_address);
        await CheckAsync(_browser, mayCreate: true);
        var learner = (await ReadAccountAsync(_browser)).GetProperty("learner").GetString();
        var person = FakeGoogle.NewColleague(_address);
        using var google = FakeGoogle.AddTo(_api!);
        using var phone = NewBrowser(google);
        phone.DefaultRequestHeaders.Add("User-Agent", "Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Firefox/140.0");

        await FakeGoogle.SignInAsync(phone, person);
        await FakeGoogle.SignInAsync(phone, person);

        var account = await ReadAccountAsync(phone);
        Assert.Equal(learner, account.GetProperty("learner").GetString());
        Assert.Equal(
            $$"""[{"way":"email","address":"{{_address}}"},{"way":"google","address":"{{_address}}"}]""",
            account.GetProperty("waysToSignIn").GetRawText());
        Assert.Equal((_address, "Google", "Firefox on Linux"), Assert.Single(_emails.Added));
        Assert.Single(_emails.Welcomes);
    }

    [PostgresFact]
    public async Task AGuestCannotAddAnAddress()
    {
        using var sent = await SendAsync(_address);
        using var response = await SendAddAsync(_browser, Guid.NewGuid().ToString(), _emails.Codes[^1]);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [PostgresFact]
    public async Task AWrongCodeOrAnotherBrowserDoesNotSignIn()
    {
        using var sent = await SendAsync(_address);
        using var someoneElse = NewBrowser(_api!);

        Assert.Equal("""{"result":"ended","triesLeft":null}""", await CheckAsync(someoneElse));
        Assert.Equal("""{"result":"wrong","triesLeft":4}""", await CheckAsync(_browser, code: "none"));
        Assert.Equal("""{"result":"signed-in","triesLeft":null}""", await CheckAsync(_browser, mayCreate: true));
    }

    [PostgresFact]
    public async Task TheNextCodeHasToWait()
    {
        using var first = await SendAsync(_address);
        using var next = await SendAsync(_address);

        Assert.Equal(HttpStatusCode.TooManyRequests, next.StatusCode);
        Assert.InRange(next.Headers.RetryAfter!.Delta!.Value.TotalSeconds, 1, 60);
        Assert.Single(_emails.Codes);
    }

    [PostgresFact]
    public async Task ItSaysWhenTheEmailCannotBeSentOrTheAddressIsNone()
    {
        using var none = await SendAsync("ona");
        Assert.Equal(HttpStatusCode.BadRequest, none.StatusCode);

        _emails.IsBroken = true;
        using var broken = await SendAsync(_address);
        Assert.Equal(HttpStatusCode.BadGateway, broken.StatusCode);
        Assert.False(broken.Headers.Contains("Set-Cookie"));
    }

    [PostgresFact]
    public async Task WithoutAKeyForEmailsItIsNotOffered()
    {
        _emails.CanSend = false;
        using var response = await SendAsync(_address);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Equal("""["passkey"]""", (await ReadAccountAsync(_browser)).GetProperty("offered").GetRawText());
    }

    [PostgresFact]
    public async Task OnlineItAlsoNeedsTheCertificateForTheCookies()
    {
        using var online = _api!.WithWebHostBuilder(host => host.UseEnvironment("Production"));
        using var browser = NewBrowser(online);
        using var response = await browser.PostAsJsonAsync("/api/account/code", new { email = _address });

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Empty(_emails.Codes);

        // Nor does it take a code from before the certificate went missing.
        using var sent = await SendAsync(_address);
        browser.DefaultRequestHeaders.Add("Cookie", sent.Headers.GetValues("Set-Cookie").Single().Split(';')[0]);
        Assert.Equal("""{"result":"ended","triesLeft":null}""", await CheckAsync(browser, mayCreate: true));
        Assert.Equal("""{"result":"signed-in","triesLeft":null}""", await CheckAsync(_browser, mayCreate: true));
    }

    [PostgresFact]
    public async Task AnotherSiteCannotAskForACode()
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/account/code")
        {
            Content = JsonContent.Create(new { email = _address }),
        };
        request.Headers.Add("Sec-Fetch-Site", "same-site");
        using var response = await _browser.SendAsync(request);

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        Assert.Empty(_emails.Codes);
    }

    private static HttpClient NewBrowser(WebApplicationFactory<Program> api) =>
        api.CreateClient(new WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri("https://localhost"),
            AllowAutoRedirect = false,
        });

    private static Task<JsonElement> ReadAccountAsync(HttpClient browser) =>
        browser.GetFromJsonAsync<JsonElement>("/api/account");

    private static async Task<string> SignInWithGoogleAsync(HttpClient browser)
    {
        await FakeGoogle.SignInAsync(browser, FakeGoogle.NewPerson());
        return (await ReadAccountAsync(browser)).GetProperty("learner").GetString()!;
    }

    private Task<HttpResponseMessage> SendAddAsync(HttpClient browser, string learner, string code) =>
        browser.PostAsJsonAsync($"/api/account/code/add?learner={learner}", new { email = _address, code });

    private async Task<string> AddAsync(HttpClient browser, string learner, string? code = null)
    {
        using var response = await SendAddAsync(browser, learner, code ?? _emails.Codes[^1]);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await response.Content.ReadAsStringAsync();
    }

    private Task<HttpResponseMessage> SendAsync(string address) =>
        _browser.PostAsJsonAsync("/api/account/code", new { email = address });

    private async Task<string> CheckAsync(HttpClient browser, string? code = null, bool mayCreate = false)
    {
        using var response = await browser.PostAsJsonAsync(
            "/api/account/code/check", new { email = _address, code = code ?? _emails.Codes[^1], mayCreate });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await response.Content.ReadAsStringAsync();
    }
}
