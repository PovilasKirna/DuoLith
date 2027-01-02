using System.Diagnostics;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Gandrius.Api.Trial;

/// <summary>
/// Tries out whether one request can start the next, and go on after the one that started it has ended. Only on the test
/// site, with pretend work. It goes away once docs/design/making-many-recordings.md is built.
/// </summary>
internal sealed partial class RunChain(
    IHttpClientFactory clients,
    IConfiguration configuration,
    IHostApplicationLifetime host,
    ILogger<RunChain> logger)
{
    /// <summary>The name of the test site, set by Vercel. Never the one from the request: the secret is sent there.</summary>
    public const string Host = "VERCEL_BRANCH_URL";

    /// <summary>Vercel adds a token to every request, which proves that what we send on comes from this project.</summary>
    public const string TokenFromVercel = "x-vercel-oidc-token";

    /// <summary>With that token in this header, a request gets past the sign-in of the test site.</summary>
    public const string TokenForVercel = "x-vercel-trusted-oidc-idp-token";

    private const string Secret = "CRON_SECRET";
    private const int MostRuns = 25;
    private const int LongestRun = 600;

    private static readonly TimeSpan Line = TimeSpan.FromSeconds(4);
    private static readonly string Container = Guid.NewGuid().ToString("N")[..6];

    /// <param name="seconds">How long each run begins new lines.</param>
    /// <param name="last">How many seconds the last line of each run takes on top.</param>
    public static async Task<Ok<string>> StartAsync(
        HttpContext context, RunChain chain, int runs = 3, int seconds = 10, int last = 0)
    {
        var plan = new Plan(Guid.NewGuid().ToString("N")[..6], 1, runs, seconds, last).WithinLimits();
        return TypedResults.Ok(await chain.BeginAsync(plan, TokenOf(context)) ? $"Chain {plan.Chain} has begun" : "It didn't begin");
    }

    public static async Task<IResult> RunAsync([AsParameters] Plan plan, HttpContext context, RunChain chain)
    {
        if (!chain.Knows(context.Request.Headers.Authorization.ToString()))
        {
            return TypedResults.Unauthorized();
        }

        // The run before this one waits only for the first bytes.
        await context.Response.WriteAsync("Begun\n", CancellationToken.None);
        await context.Response.Body.FlushAsync(CancellationToken.None);
        await chain.WorkAsync(plan.WithinLimits(), TokenOf(context), context.RequestAborted);
        return TypedResults.Empty;
    }

    private async Task WorkAsync(Plan plan, string token, CancellationToken left)
    {
        using var whenLeft = left.Register(() => LogLeft(plan.Chain, plan.Number));
        using var whenStopping = host.ApplicationStopping.Register(() => LogStopping(plan.Chain, plan.Number));
        var clock = Stopwatch.StartNew();
        LogBegun(plan.Chain, plan.Number, plan.Of, Container);
        for (var line = 1; clock.Elapsed.TotalSeconds < plan.Seconds; line++)
        {
            await Task.Delay(Line, CancellationToken.None);
            LogLine(plan.Chain, plan.Number, line, clock.Elapsed.TotalSeconds);
        }

        await Task.Delay(TimeSpan.FromSeconds(plan.Last), CancellationToken.None);
        LogDone(plan.Chain, plan.Number, clock.Elapsed.TotalSeconds);
        if (plan.Number < plan.Of)
        {
            await BeginAsync(plan with { Number = plan.Number + 1 }, token);
        }
    }

    private async Task<bool> BeginAsync(Plan plan, string token)
    {
        if (!Uri.TryCreate($"https://{configuration[Host]}", UriKind.Absolute, out var site))
        {
            LogNoAddress(Host);
            return false;
        }

        var path = $"/api/trial/run?chain={plan.Chain}&number={plan.Number}&of={plan.Of}&seconds={plan.Seconds}&last={plan.Last}";
        using var request = new HttpRequestMessage(HttpMethod.Post, new Uri(site, path));
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", configuration[Secret]);
        request.Headers.TryAddWithoutValidation(TokenForVercel, token);
        try
        {
            using var client = clients.CreateClient(nameof(RunChain));
            using var response = await client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead);
            LogAnswer(plan.Chain, plan.Number, (int)response.StatusCode);
            return response.IsSuccessStatusCode;
        }
        catch (Exception error) when (error is HttpRequestException or TaskCanceledException)
        {
            LogNotBegun(error, plan.Chain, plan.Number);
            return false;
        }
    }

    private static string TokenOf(HttpContext context) => context.Request.Headers[TokenFromVercel].ToString();

    private bool Knows(string authorization) =>
        configuration[Secret] is { Length: > 0 } secret
        && CryptographicOperations.FixedTimeEquals(Hash($"Bearer {secret}"), Hash(authorization));

    private static byte[] Hash(string text) => SHA256.HashData(Encoding.UTF8.GetBytes(text));

    [LoggerMessage(LogLevel.Information, "Chain {Chain}: run {Number} of {Of} has begun in container {Container}")]
    private partial void LogBegun(string chain, int number, int of, string container);

    [LoggerMessage(LogLevel.Information, "Chain {Chain}: run {Number}, line {Line} after {Seconds:F0} s")]
    private partial void LogLine(string chain, int number, int line, double seconds);

    [LoggerMessage(LogLevel.Information, "Chain {Chain}: run {Number} is done after {Seconds:F0} s")]
    private partial void LogDone(string chain, int number, double seconds);

    [LoggerMessage(LogLevel.Information, "Chain {Chain}: whoever started run {Number} has left")]
    private partial void LogLeft(string chain, int number);

    [LoggerMessage(LogLevel.Warning, "Chain {Chain}: the container has to stop during run {Number}")]
    private partial void LogStopping(string chain, int number);

    [LoggerMessage(LogLevel.Information, "Chain {Chain}: run {Number} answered {Status}")]
    private partial void LogAnswer(string chain, int number, int status);

    [LoggerMessage(LogLevel.Error, "Chain {Chain}: run {Number} didn't begin")]
    private partial void LogNotBegun(Exception error, string chain, int number);

    [LoggerMessage(LogLevel.Error, "{Setting} isn't an address")]
    private partial void LogNoAddress(string setting);

    internal sealed record Plan(string Chain, int Number, int Of, int Seconds, int Last)
    {
        public Plan WithinLimits() => this with
        {
            Number = Math.Max(Number, 1),
            Of = Math.Clamp(Of, 1, MostRuns),
            Seconds = Math.Clamp(Seconds, 0, LongestRun),
            Last = Math.Clamp(Last, 0, LongestRun),
        };
    }
}
