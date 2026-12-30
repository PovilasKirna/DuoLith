using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;

namespace Gandrius.Api.Tests;

public sealed class ApiTests(WebApplicationFactory<Program> factory) : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task HealthReportsStatusVersionAndCommit()
    {
        using var deployed = factory.WithWebHostBuilder(host => host.UseSetting("VERCEL_GIT_COMMIT_SHA", "abc123"));
        var health = await deployed.CreateClient().GetFromJsonAsync<JsonElement>("/api/health");

        Assert.Equal("healthy", health.GetProperty("status").GetString());
        Assert.Matches(@"^\d+\.\d+\.\d+$", health.GetProperty("version").GetString());
        Assert.Equal("abc123", health.GetProperty("commit").GetString());
    }

    [Fact]
    public async Task OpenApiDocumentDescribesTheHealthEndpoint()
    {
        var document = await factory.CreateClient().GetFromJsonAsync<JsonElement>("/api/openapi/v1.json");

        var get = document.GetProperty("paths").GetProperty("/api/health").GetProperty("get");
        Assert.Equal("GetHealth", get.GetProperty("operationId").GetString());
    }

    [Fact]
    public async Task UnknownAddressAnswersWithProblemDetails()
    {
        using var response = await factory.CreateClient().GetAsync("/api/nothing-here");

        await AssertProblemAsync(response, HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task UnexpectedErrorAnswersWithProblemDetailsAndHidesTheCause()
    {
        using var failing = factory.WithWebHostBuilder(host => host
            .UseEnvironment("Production")
            .ConfigureServices(services => services.AddSingleton<IStartupFilter, FailAfterRouting>()));
        using var response = await failing.CreateClient().GetAsync("/api/nothing-here");

        await AssertProblemAsync(response, HttpStatusCode.InternalServerError);
        Assert.DoesNotContain(FailAfterRouting.Cause, await response.Content.ReadAsStringAsync());
    }

    [Theory]
    [InlineData("1", "203.0.113.7")]
    [InlineData(null, "unknown")]
    public async Task OnlyVercelIsBelievedAboutTheVisitorsAddress(string? vercel, string expected)
    {
        using var hosted = factory.WithWebHostBuilder(host => host
            .UseSetting("VERCEL", vercel)
            .ConfigureServices(services => services.AddSingleton<IStartupFilter, AnswerWithAddress>()));
        using var browser = hosted.CreateClient();
        browser.DefaultRequestHeaders.Add("X-Forwarded-For", "203.0.113.7");

        Assert.Equal(expected, await browser.GetStringAsync("/address"));
    }

    private static async Task AssertProblemAsync(HttpResponseMessage response, HttpStatusCode expected)
    {
        Assert.Equal(expected, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        var problem = await response.Content.ReadFromJsonAsync<ProblemDetails>();
        Assert.Equal((int)expected, problem?.Status);
    }

    private sealed class AnswerWithAddress : IStartupFilter
    {
        public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next) => app =>
        {
            next(app);
            app.Run(context => context.Response.WriteAsync(context.Connection.RemoteIpAddress?.ToString() ?? "unknown"));
        };
    }

    private sealed class FailAfterRouting : IStartupFilter
    {
        public const string Cause = "secret cause";

        public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next) => app =>
        {
            next(app);
            app.Run(_ => throw new InvalidOperationException(Cause));
        };
    }
}
