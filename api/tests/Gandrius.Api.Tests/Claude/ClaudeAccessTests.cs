using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using Gandrius.Api.Tests.Admin;
using Gandrius.Api.Tests.Course;
using Gandrius.Application.Admin;
using Gandrius.Tests.Support;

namespace Gandrius.Api.Tests.Claude;

public sealed class ClaudeAccessTests(ReleasedCourse released) : IClassFixture<ReleasedCourse>, IDisposable
{
    private readonly Panel? _panel = TestDatabase.IsAvailable ? new Panel(released) : null;

    public void Dispose() => _panel?.Dispose();

    [PostgresFact]
    public async Task OnlyAKeyThatWorksOpensItAndTheAnswerNeverSaysWhy()
    {
        var ona = await _panel!.NewMemberAsync(Role.Admin);
        var (id, secret) = await Panel.MakeKeyAsync(ona);
        using var claude = _panel.NewBrowser();
        Assert.Equal(HttpStatusCode.OK, (await GreetAsync(claude, $"Bearer {secret}")).Status);

        using var ended = await ona.Browser.DeleteAsync($"/api/admin/keys/{id}");
        var refusals = new[]
        {
            await GreetAsync(claude, $"Bearer {secret}"),
            await GreetAsync(claude, $"Bearer {ClaudeKey.Create().ToText()}"),
            await GreetAsync(claude, "Bearer something"),
            await GreetAsync(claude, $"Basic {secret}"),
            await GreetAsync(claude, authorization: null),
            // Signed in as an admin, but without a key.
            await GreetAsync(ona.Browser, authorization: null),
        };

        Assert.All(refusals, refusal => Assert.Equal(HttpStatusCode.Unauthorized, refusal.Status));
        Assert.Single(refusals.Select(refusal => WithoutTrace(refusal.Body)).Distinct());
    }

    [PostgresFact]
    public async Task ItNeedsNoSessionAndNothingIsKeptByABrowser()
    {
        var (_, secret) = await Panel.MakeKeyAsync(await _panel!.NewMemberAsync(Role.Admin));
        using var claude = _panel.NewBrowser();

        // Without the greeting first, as when the container has stopped in between.
        using var response = await SendAsync(
            claude, $"Bearer {secret}", new { jsonrpc = "2.0", id = 1, method = "tools/call", @params = new { name = "get_course", arguments = new { } } });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Contains("raides", await response.Content.ReadAsStringAsync(), StringComparison.Ordinal);
        Assert.False(response.Headers.Contains("Mcp-Session-Id"));
        Assert.True(response.Headers.CacheControl!.NoStore);
    }

    /// <summary>Each answer has its own number for finding it in the log.</summary>
    private static string WithoutTrace(string body)
    {
        var problem = JsonNode.Parse(body)!.AsObject();
        problem.Remove("traceId");
        return problem.ToJsonString();
    }

    private static async Task<(HttpStatusCode Status, string Body)> GreetAsync(HttpClient browser, string? authorization)
    {
        using var response = await SendAsync(browser, authorization, new
        {
            jsonrpc = "2.0",
            id = 1,
            method = "initialize",
            @params = new { protocolVersion = "2025-06-18", capabilities = new { }, clientInfo = new { name = "test", version = "1" } },
        });
        return (response.StatusCode, await response.Content.ReadAsStringAsync());
    }

    private static async Task<HttpResponseMessage> SendAsync(HttpClient browser, string? authorization, object message)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/mcp") { Content = JsonContent.Create(message) };
        request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
        request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("text/event-stream"));
        request.Headers.TryAddWithoutValidation("Authorization", authorization);
        return await browser.SendAsync(request);
    }
}
