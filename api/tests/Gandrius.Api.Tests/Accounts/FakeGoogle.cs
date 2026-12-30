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
