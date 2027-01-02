using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Headers;
using Gandrius.Api.Trial;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;

namespace Gandrius.Api.Tests.Trial;

public sealed class RunChainTests(WebApplicationFactory<Program> factory) : IClassFixture<WebApplicationFactory<Program>>
{
    private const string Secret = "only-vercel-knows";
    private const string Run = "/api/trial/run?chain=abc&number=1&of=1&seconds=0&last=0";

    [Fact]
    public async Task EachRunStartsTheNextWithItsOwnTokenUntilTheLast()
    {
        using var calls = new CallsThroughVercel();
        using var api = OnSite("preview", calls);
        calls.InnerHandler = api.Server.CreateHandler();

        using var browser = api.CreateClient();
        browser.DefaultRequestHeaders.Add(RunChain.TokenFromVercel, "token 0");

        var answer = await browser.GetStringAsync("/api/trial/start?runs=3&seconds=0");

        Assert.Contains("has begun", answer, StringComparison.Ordinal);
        await calls.WaitForAsync(3);
        Assert.Equal(["token 0", "token 1", "token 2"], calls.Tokens);
    }

    [Theory]
    [InlineData("production")]
    [InlineData(null)]
    public async Task ItIsOnlyOnTheTestSite(string? site)
    {
        using var api = OnSite(site);
        using var start = await api.CreateClient().GetAsync("/api/trial/start");
        using var run = await RunAsync(api, Secret);
        using var runWithoutPlan = await api.CreateClient().PostAsync("/api/trial/run", content: null);

        Assert.Equal(HttpStatusCode.NotFound, start.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, run.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, runWithoutPlan.StatusCode);
    }

    [Fact]
    public void ALongerPlanIsCutToTheLimits()
    {
        var plan = new RunChain.Plan("abc", -1, 100, 3600, -5).WithinLimits();

        Assert.Equal(new RunChain.Plan("abc", 1, 25, 600, 0), plan);
    }

    [Theory]
    [InlineData(Secret, HttpStatusCode.OK)]
    [InlineData("something-else", HttpStatusCode.Unauthorized)]
    public async Task ARunNeedsTheSecret(string secret, HttpStatusCode expected)
    {
        using var api = OnSite("preview");
        using var response = await RunAsync(api, secret);

        Assert.Equal(expected, response.StatusCode);
    }

    private WebApplicationFactory<Program> OnSite(string? site, HttpMessageHandler? handler = null) =>
        factory.WithWebHostBuilder(host => host
            .UseSetting("VERCEL_ENV", site)
            .UseSetting("CRON_SECRET", Secret)
            .UseSetting(RunChain.Host, "localhost")
            .ConfigureServices(services =>
            {
                if (handler is not null)
                {
                    services.AddHttpClient(nameof(RunChain)).ConfigurePrimaryHttpMessageHandler(() => handler);
                }
            }));

    private static async Task<HttpResponseMessage> RunAsync(WebApplicationFactory<Program> api, string secret)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, Run);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", secret);
        return await api.CreateClient().SendAsync(request);
    }

    /// <summary>Does what Vercel does: every request that comes in gets a new token.</summary>
    private sealed class CallsThroughVercel : DelegatingHandler
    {
        private readonly SemaphoreSlim _calls = new(0);
        private readonly ConcurrentQueue<string> _tokens = new();

        public IEnumerable<string> Tokens => _tokens;

        public async Task WaitForAsync(int count)
        {
            for (var call = 0; call < count; call++)
            {
                Assert.True(await _calls.WaitAsync(TimeSpan.FromSeconds(10)), $"Only {call} runs were started");
            }
        }

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            _tokens.Enqueue(request.Headers.GetValues(RunChain.TokenForVercel).Single());
            request.Headers.Add(RunChain.TokenFromVercel, $"token {_tokens.Count}");
            _calls.Release();
            return base.SendAsync(request, cancellationToken);
        }

        protected override void Dispose(bool disposing)
        {
            _calls.Dispose();
            base.Dispose(disposing);
        }
    }
}
