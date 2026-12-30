using System.Buffers.Text;
using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using Gandrius.Api.Course;
using Gandrius.Tests.Support;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Gandrius.Api.Tests.Accounts;

public sealed class CookieKeyTests : IAsyncLifetime
{
    private const string Setting = "Authentication:KeyCertificate";

    private readonly TestDatabase _database = new();
    private readonly string _certificate = NewCertificate();
    private readonly string _guestKey = Base64Url.EncodeToString(RandomNumberGenerator.GetBytes(32));

    public Task InitializeAsync() => _database.InitializeAsync();

    public Task DisposeAsync() => _database.DisposeAsync();

    [PostgresFact]
    public async Task WithACertificateOnlyEncryptedKeysCount()
    {
        await using var before = Start(certificate: null);
        Assert.Equal("The database is up to date.", await MigrateAsync(before));
        await RunAsync(before, "import", RealCourse.Root);
        await RunAsync(before, "release");
        var oldCookie = await SignUpAsync(before);
        Assert.Equal(0, await CountKeysAsync(encrypted: true));

        // The old container still answers during a deployment, and can even make another key. The new one trusts neither.
        await using var after = Start(_certificate);
        Assert.Equal(HttpStatusCode.NoContent, await OpenAsync(after, oldCookie));
        Assert.Equal(HttpStatusCode.OK, await OpenAsync(before, oldCookie));

        // The guest key brings them back, and the new cookie works in every container.
        var cookie = await SignUpAsync(after);
        await using var another = Start(_certificate);
        Assert.Equal(HttpStatusCode.OK, await OpenAsync(another, cookie));
        Assert.Equal(1, await _database.QueryAsync<long>("SELECT count(*) FROM progress.learners"));
        Assert.Equal((1, 1), (await CountKeysAsync(encrypted: false), await CountKeysAsync(encrypted: true)));
    }

    public static TheoryData<string, string> UselessCertificates => new()
    {
        { "bm90IGEgY2VydGlmaWNhdGU=", "can't be read" },
        { NewCertificate(withKey: false), "no private RSA key" },
        { NewEllipticCertificate(), "no private RSA key" },
    };

    [Theory]
    [MemberData(nameof(UselessCertificates))]
    public void ACertificateThatIsOfNoUseStopsTheApiWithoutShowingIt(string certificate, string problem)
    {
        using var api = Start(certificate);

        var error = Assert.Throws<InvalidOperationException>(() => api.CreateClient());

        Assert.Contains(problem, error.Message, StringComparison.Ordinal);
        Assert.DoesNotContain(certificate, error.ToString(), StringComparison.Ordinal);
    }

    [PostgresTheory]
    [InlineData(false, HttpStatusCode.NotFound)]
    [InlineData(true, HttpStatusCode.Redirect)]
    public async Task OnlineNobodyCanSignInWithoutACertificate(bool hasCertificate, HttpStatusCode expected)
    {
        await using var api = Start(hasCertificate ? _certificate : null).WithWebHostBuilder(host => host
            .UseEnvironment("Production")
            .UseSetting("Authentication:Google:ClientId", "our-id")
            .UseSetting("Authentication:Google:ClientSecret", "our-secret"));
        await MigrateAsync(api);

        using var response = await NewBrowser(api).GetAsync("/api/account/google");

        Assert.Equal(expected, response.StatusCode);
    }

    private static string NewCertificate(bool withKey = true)
    {
        using var key = RSA.Create(2048);
        return Export(new("CN=test", key, HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1), withKey);
    }

    private static string NewEllipticCertificate()
    {
        using var key = ECDsa.Create(ECCurve.NamedCurves.nistP256);
        return Export(new("CN=test", key, HashAlgorithmName.SHA256), withKey: true);
    }

    private static string Export(CertificateRequest request, bool withKey)
    {
        using var full = request.CreateSelfSigned(DateTimeOffset.UtcNow.AddDays(-1), DateTimeOffset.UtcNow.AddDays(1));
        using var open = X509CertificateLoader.LoadCertificate(full.RawData);
        return Convert.ToBase64String((withKey ? full : open).Export(X509ContentType.Pkcs12)!);
    }

    private static HttpClient NewBrowser(WebApplicationFactory<Program> api) =>
        api.CreateClient(new() { BaseAddress = new Uri("https://localhost"), AllowAutoRedirect = false });

    private static Task<string> MigrateAsync(WebApplicationFactory<Program> api) => RunAsync(api, "migrate");

    private static async Task<string> RunAsync(WebApplicationFactory<Program> api, params string[] command)
    {
        await using var output = new StringWriter();
        Assert.Equal(0, await CourseCommands.RunAsync(api.Services, command, output));
        return output.ToString().ReplaceLineEndings(" ").Trim();
    }

    private static async Task<HttpStatusCode> OpenAsync(WebApplicationFactory<Program> api, string cookie)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/progress");
        request.Headers.Add("Cookie", cookie);
        using var response = await NewBrowser(api).SendAsync(request);
        return response.StatusCode;
    }

    private async Task<string> SignUpAsync(WebApplicationFactory<Program> api)
    {
        using var response = await NewBrowser(api).PostAsJsonAsync(
            "/api/progress/events", new { guestKey = _guestKey, events = Array.Empty<object>() });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return response.Headers.GetValues("Set-Cookie").Single().Split(';')[0];
    }

    private Task<long> CountKeysAsync(bool encrypted) => _database.QueryAsync<long>(
        $"SELECT count(*) FROM hosting.data_protection_keys WHERE (xml LIKE '%<EncryptedData%') = {encrypted}");

    private WebApplicationFactory<Program> Start(string? certificate) =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(host =>
        {
            var address = TestDatabase.IsAvailable ? _database.Url : "";
            host.UseSetting("DATABASE_URL", address).UseSetting("DATABASE_URL_UNPOOLED", address)
                .UseSetting(Setting, certificate ?? "");
        });
}
