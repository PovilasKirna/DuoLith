using System.Buffers.Text;
using System.Security.Cryptography;
using System.Text;
using Gandrius.Application.Reminders;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Gandrius.Api.Reminders;

/// <summary>For Vercel's schedule, and for people who switch an email off. See docs/design/reminders.md.</summary>
internal static class ReminderEndpoints
{
    /// <summary>Vercel sends it with every scheduled request.</summary>
    public const string Secret = "CRON_SECRET";

    private const string Off = "/off/{key}/{kind}";

    public static void MapReminders(this IEndpointRouteBuilder routes)
    {
        var emails = routes.MapGroup("/emails").WithTags("Emails");
        emails.MapPost("/send", SendAsync).ExcludeFromDescription();
        emails.MapPost(Off, SwitchOffAsync)
            .WithName("SwitchEmailOff")
            .WithSummary("Switches one kind of email off, or all, with the key from an email. Safe to repeat.")
            .WithDescription("An unknown key gets the same answer as a real one.")
            .ProducesProblem(StatusCodes.Status404NotFound);

        // Mail programs show the address that mail services send a POST to, and some open it.
        emails.MapGet(Off, GoToPage).ExcludeFromDescription();
    }

    private static async Task<Results<Ok<RunResponse>, UnauthorizedHttpResult>> SendAsync(
        HttpRequest request,
        IConfiguration configuration,
        SendReminders send,
        TimeProvider clock,
        CancellationToken cancellationToken) =>
        IsFromSchedule(request, configuration[Secret])
            ? TypedResults.Ok(new RunResponse(await send.ExecuteAsync(clock.GetUtcNow(), cancellationToken)))
            : TypedResults.Unauthorized();

    /// <param name="kind">"streak", "week", "away" or "all".</param>
    private static async Task<Results<Ok, NotFound>> SwitchOffAsync(
        string key, string kind, IEmailChoiceStore choices, CancellationToken cancellationToken)
    {
        if (!EmailKindName.TryRead(kind, out var kinds))
        {
            return TypedResults.NotFound();
        }

        if (Base64Url.IsValid(key))
        {
            await choices.SwitchOffAsync(Base64Url.DecodeFromChars(key), kinds, cancellationToken);
        }

        return TypedResults.Ok();
    }

    /// <summary>Opening it changes nothing, because some mail programs open every link to check it.</summary>
    private static Results<RedirectHttpResult, NotFound> GoToPage(string key, string kind) =>
        EmailKindName.TryRead(kind, out _) && Base64Url.IsValid(key)
            ? TypedResults.LocalRedirect($"/emails/off/{Uri.EscapeDataString(key)}/{kind}")
            : TypedResults.NotFound();

    /// <summary>Without a secret in the settings, nobody can start a run.</summary>
    private static bool IsFromSchedule(HttpRequest request, string? secret) =>
        !string.IsNullOrEmpty(secret)
        && CryptographicOperations.FixedTimeEquals(
            Hash($"Bearer {secret}"), Hash(request.Headers.Authorization.ToString()));

    /// <summary>Hashes have one length, so the time it takes doesn't give away the length of the secret.</summary>
    private static byte[] Hash(string text) => SHA256.HashData(Encoding.UTF8.GetBytes(text));

    private sealed record RunResponse(int Sent);
}
