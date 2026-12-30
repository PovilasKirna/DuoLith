using System.Security.Cryptography;
using System.Text;
using Gandrius.Application.Reminders;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Gandrius.Api.Reminders;

internal static partial class ReminderEndpoints
{
    /// <summary>Vercel sends it with every scheduled request.</summary>
    public const string Secret = "CRON_SECRET";

    public static void MapReminders(this IEndpointRouteBuilder routes) =>
        routes.MapPost("/emails/send", SendAsync).ExcludeFromDescription();

    /// <summary>One run. It doesn't send anything yet: it shows that the schedule, the database and the time zones work.</summary>
    private static async Task<Results<Ok<RunResponse>, UnauthorizedHttpResult>> SendAsync(
        HttpRequest request,
        IConfiguration configuration,
        IReminderStore reminders,
        TimeProvider clock,
        ILoggerFactory loggers,
        CancellationToken cancellationToken)
    {
        if (!IsFromSchedule(request, configuration[Secret]))
        {
            return TypedResults.Unauthorized();
        }

        var people = await reminders.CountPeopleAsync(cancellationToken);
        LogRun(loggers.CreateLogger("Reminders"), people, LocalTime.In("Europe/Vilnius", clock.GetUtcNow()));
        return TypedResults.Ok(new RunResponse(people));
    }

    /// <summary>Without a secret in the settings, nobody can start a run.</summary>
    private static bool IsFromSchedule(HttpRequest request, string? secret) =>
        !string.IsNullOrEmpty(secret)
        && CryptographicOperations.FixedTimeEquals(
            Hash($"Bearer {secret}"), Hash(request.Headers.Authorization.ToString()));

    /// <summary>Hashes have one length, so the time it takes doesn't give away the length of the secret.</summary>
    private static byte[] Hash(string text) => SHA256.HashData(Encoding.UTF8.GetBytes(text));

    [LoggerMessage(LogLevel.Information, "Checked the emails of {People} people. In Vilnius it's {LocalTime:yyyy-MM-dd HH:mm}")]
    private static partial void LogRun(ILogger logger, int people, DateTimeOffset localTime);

    /// <param name="People">How many have an account.</param>
    private sealed record RunResponse(int People);
}
