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
    /// <summary>The address of this API inside the deployment. Vercel sets it, from the binding in vercel.json.</summary>
    public const string Address = "API_INTERNAL_URL";

    private const string Secret = "CRON_SECRET";
    private const int MostRuns = 25;
    private const int LongestRun = 600;

    private static readonly TimeSpan Line = TimeSpan.FromSeconds(4);
    private static readonly string Container = Guid.NewGuid().ToString("N")[..6];

    private bool IsTestSite => configuration["VERCEL_ENV"] == "preview";

    /// <param name="seconds">How long each run begins new lines.</param>
    /// <param name="last">How many seconds the last line of each run takes on top.</param>
    public static async Task<Results<Ok<string>, NotFound>> StartAsync(
        RunChain chain, int runs = 3, int seconds = 10, int last = 0)
    {
        if (!chain.IsTestSite)
        {
            return TypedResults.NotFound();
        }

        var plan = new Plan(
            Guid.NewGuid().ToString("N")[..6],
            1,
            Math.Clamp(runs, 1, MostRuns),
            Math.Clamp(seconds, 0, LongestRun),
            Math.Clamp(last, 0, LongestRun));
        return TypedResults.Ok(await chain.BeginAsync(plan) ? $"Chain {plan.Chain} has begun" : "It didn't begin");
    }

    public static async Task<IResult> RunAsync([AsParameters] Plan plan, HttpContext context, RunChain chain)
    {
        if (!chain.IsTestSite)
        {
            return TypedResults.NotFound();
        }

        if (!chain.Knows(context.Request.Headers.Authorization.ToString()))
        {
            return TypedResults.Unauthorized();
        }

        // The run before this one waits only for the first bytes.
        await context.Response.WriteAsync("Begun\n", CancellationToken.None);
        await context.Response.Body.FlushAsync(CancellationToken.None);
        await chain.WorkAsync(plan, context.RequestAborted);
        return TypedResults.Empty;
    }

    private async Task WorkAsync(Plan plan, CancellationToken left)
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
            await BeginAsync(plan with { Number = plan.Number + 1 });
        }
    }

    private async Task<bool> BeginAsync(Plan plan)
    {
        if (!Uri.TryCreate(configuration[Address], UriKind.Absolute, out var address))
        {
            LogNoAddress(Address);
            return false;
        }

        var path = $"api/trial/run?chain={plan.Chain}&number={plan.Number}&of={plan.Of}&seconds={plan.Seconds}&last={plan.Last}";
        using var request = new HttpRequestMessage(HttpMethod.Post, new Uri(address, path));
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", configuration[Secret]);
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

    internal sealed record Plan(string Chain, int Number, int Of, int Seconds, int Last);
}
