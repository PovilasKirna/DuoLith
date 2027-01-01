using System.Text.Json;
using ModelContextProtocol.Client;
using ModelContextProtocol.Protocol;

namespace Gandrius.Api.Tests.Claude;

/// <summary>Uses the tools as Claude does, with the official client.</summary>
internal static class ClaudeClient
{
    public static Task<McpClient> ConnectAsync(HttpClient http, string secret) => McpClient.CreateAsync(
        new HttpClientTransport(
            new HttpClientTransportOptions
            {
                Endpoint = new Uri(http.BaseAddress!, "/api/mcp"),
                TransportMode = HttpTransportMode.StreamableHttp,
                AdditionalHeaders = new Dictionary<string, string> { ["Authorization"] = $"Bearer {secret}" },
            },
            http));

    /// <returns>What Claude reads, as JSON.</returns>
    public static async Task<JsonElement> UseAsync(this McpClient claude, string tool, object? input = null)
    {
        var (isError, text) = await TryAsync(claude, tool, input);
        Assert.False(isError, text);
        return JsonSerializer.Deserialize<JsonElement>(text);
    }

    /// <returns>What Claude reads when it doesn't work.</returns>
    public static async Task<string> FailAsync(this McpClient claude, string tool, object? input = null)
    {
        var (isError, text) = await TryAsync(claude, tool, input);
        Assert.True(isError, text);
        return text;
    }

    private static async Task<(bool IsError, string Text)> TryAsync(McpClient claude, string tool, object? input)
    {
        var arguments = input is null
            ? null
            : JsonSerializer.SerializeToElement(input).EnumerateObject()
                .ToDictionary(each => each.Name, each => (object?)each.Value);
        var result = await claude.CallToolAsync(tool, arguments);
        return (result.IsError == true, Assert.IsType<TextContentBlock>(Assert.Single(result.Content)).Text);
    }
}
