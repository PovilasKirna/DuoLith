using System.Net;
using System.Text;
using System.Web;
using Microsoft.AspNetCore.Authentication.Google;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;

namespace Gandrius.Api.Tests.Accounts;

/// <summary>
/// What the API asks Google after someone came back. The code that they bring is the answer about who they are, in JSON.
/// </summary>
internal sealed class FakeGoogle : HttpMessageHandler
{
    /// <summary>With this code, Google can't be reached when the API asks who it is.</summary>
    public const string Unreachable = "unreachable";

    public static WebApplicationFactory<Program> AddTo(WebApplicationFactory<Program> api) =>
        api.WithWebHostBuilder(host => host
            .UseSetting("Authentication:Google:ClientId", "our-id")
            .UseSetting("Authentication:Google:ClientSecret", "our-secret")
            .ConfigureTestServices(services => services.Configure<GoogleOptions>(
                "google", options => options.BackchannelHttpHandler = new FakeGoogle())));

    /// <summary>With this address, Google only knows that it was theirs once.</summary>
    /// <returns>The code that this person brings back from Google.</returns>
    public static string NewPerson(string email = "ona@example.com") =>
        $$"""{ "sub": "{{Guid.NewGuid():N}}", "email": "{{email}}", "email_verified": true, "name": "Ona" }""";

    /// <summary>With an address that a company gives out, which runs their Google account too.</summary>
    /// <returns>The code that this person brings back from Google.</returns>
    public static string NewColleague(string email) =>
        NewPerson(email).Replace("{ ", """{ "hd": "example.com", """, StringComparison.Ordinal);

    /// <summary>Goes to Google, but doesn't come back yet.</summary>
    /// <returns>The state that has to come back with them.</returns>
    public static async Task<string> AskAsync(HttpClient browser, string returnTo, string? addTo = null)
    {
        var toAdd = addTo is null ? null : $"&addTo={addTo}";
        using var response = await browser.GetAsync(
            $"/api/account/google?returnTo={Uri.EscapeDataString(returnTo)}{toAdd}");
        Assert.Equal(HttpStatusCode.Redirect, response.StatusCode);
        return Uri.EscapeDataString(HttpUtility.ParseQueryString(response.Headers.Location!.Query)["state"]!);
    }

    /// <returns>Where the browser goes in the end.</returns>
    public static async Task<string?> SignInAsync(
        HttpClient browser, string person, string returnTo = "/", string? addTo = null)
    {
        var state = await AskAsync(browser, returnTo, addTo);
        using var response = await browser.GetAsync(
            $"/api/account/google/callback?code={Uri.EscapeDataString(person)}&state={state}");
        return response.Headers.Location?.OriginalString;
    }

    /// <returns>One of the cookies that the browser gets.</returns>
    public static async Task<string> SignInAndCopyCookieAsync(
        HttpClient browser, string person, string name = "__Host-learner")
    {
        var state = await AskAsync(browser, "/");
        using var response = await browser.GetAsync(
            $"/api/account/google/callback?code={Uri.EscapeDataString(person)}&state={state}");
        return response.Headers.GetValues("Set-Cookie")
            .Single(cookie => cookie.StartsWith($"{name}=", StringComparison.Ordinal)).Split(';')[0];
    }

    protected override async Task<HttpResponseMessage> SendAsync(
        HttpRequestMessage request, CancellationToken cancellationToken)
    {
        if (request.Method == HttpMethod.Get)
        {
            var person = Uri.UnescapeDataString(request.Headers.Authorization!.Parameter!);
            return person == Unreachable ? throw new HttpRequestException("No connection") : Json(person);
        }

        var form = HttpUtility.ParseQueryString(await request.Content!.ReadAsStringAsync(cancellationToken));
        Assert.Equal("our-secret", form["client_secret"]);
        return Json($$"""{ "access_token": "{{Uri.EscapeDataString(form["code"]!)}}", "token_type": "Bearer" }""");
    }

    private static HttpResponseMessage Json(string text) =>
        new(HttpStatusCode.OK) { Content = new StringContent(text, Encoding.UTF8, "application/json") };
}
