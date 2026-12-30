using System.ComponentModel;
using Gandrius.Api.Progress;
using Gandrius.Application.Accounts;
using Gandrius.Application.Progress;
using Gandrius.Application.Reminders;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Gandrius.Api.Accounts;

/// <summary>The emails that people can switch on. See docs/design/reminders.md.</summary>
internal static class EmailChoiceEndpoints
{
    public static void MapEmailChoices(this RouteGroupBuilder account)
    {
        var emails = account.MapGroup("/emails")
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status409Conflict);
        emails.MapGet("/", GetAsync)
            .WithName("GetEmailChoices")
            .WithSummary("Which emails the owner of the account wants, and where they go.");
        emails.MapPut("/", SaveAsync)
            .WithName("SaveEmailChoices")
            .WithSummary("Switches emails on and off. Safe to repeat.");
        account.MapPut("/emails/time-zone", MoveAsync)
            .WithName("SaveTimeZone")
            .WithSummary("Where the learner is now. Kept only when they have an email switched on. Safe to repeat.");
    }

    /// <param name="learner">Whose account is on the screen. Another tab can have signed in someone else.</param>
    private static async Task<Results<Ok<EmailChoicesResponse>, ProblemHttpResult>> GetAsync(
        HttpContext context,
        IAccountStore accounts,
        IEmailChoiceStore emails,
        Guid learner,
        CancellationToken cancellationToken)
    {
        var (current, refusal) = await ReadOwnerAsync(context, learner);
        if (current is null)
        {
            return refusal!;
        }

        var ways = await accounts.FindWaysToSignInAsync(current.Id, cancellationToken);
        var choices = await emails.FindAsync(current.Id, cancellationToken);
        return TypedResults.Ok(new EmailChoicesResponse(
            ReminderAddress.Of(ways)?.Value,
            choices.StreakReminder,
            choices.WeeklySummary,
            choices.BeenAway,
            choices.TimeZone));
    }

    /// <param name="learner">Whose account was on the screen. Another tab can have signed in someone else.</param>
    private static async Task<Results<NoContent, ProblemHttpResult>> SaveAsync(
        SentEmailChoices sent,
        HttpContext context,
        IEmailChoiceStore emails,
        TimeProvider clock,
        Guid learner,
        CancellationToken cancellationToken)
    {
        var (current, refusal) = await ReadOwnerAsync(context, learner);
        if (current is null)
        {
            return refusal!;
        }

        var zone = LocalTime.IsKnown(sent.TimeZone) ? sent.TimeZone : null;
        var choices = new EmailChoices(sent.StreakReminder, sent.WeeklySummary, sent.BeenAway, zone);
        return await emails.SaveAsync(current, choices, clock.GetUtcNow(), cancellationToken)
            ? TypedResults.NoContent()
            : RecentSignIn.NobodySignedIn();
    }

    /// <summary>The app doesn't know who has an account, so it also calls this for guests. For them it does nothing.</summary>
    /// <param name="learner">Whose progress was on the screen.</param>
    private static async Task<NoContent> MoveAsync(
        SentTimeZone sent,
        HttpContext context,
        IEmailChoiceStore emails,
        Guid learner,
        CancellationToken cancellationToken)
    {
        if (LocalTime.IsKnown(sent.TimeZone) && (await context.ReadLearnerAsync())?.Id == learner)
        {
            await emails.MoveAsync(learner, sent.TimeZone, cancellationToken);
        }

        return TypedResults.NoContent();
    }

    /// <summary>These choices don't need a sign-in from just before.</summary>
    private static async Task<(RememberedLearner? Learner, ProblemHttpResult? Refusal)> ReadOwnerAsync(
        HttpContext context, Guid learner)
    {
        if (await context.ReadLearnerAsync() is not { } current || await context.ReadSignInTimeAsync() is null)
        {
            return (null, RecentSignIn.NobodySignedIn());
        }

        return current.Id == learner ? (current, null) : (null, RecentSignIn.SomeoneElse());
    }
}

internal sealed record EmailChoicesResponse(
    [property: Description("The one that gets the codes, or else the one from Google. Null when Google hasn’t verified it.")]
    string? Address,
    [property: Description("In the evening, when a streak is about to end.")] bool StreakReminder,
    [property: Description("On Monday, about the week before.")] bool WeeklySummary,
    [property: Description("After two weeks without a lesson.")] bool BeenAway,
    [property: Description("The emails go by the time there. Null when it’s unknown, or when all are off.")] string? TimeZone);

internal sealed record SentTimeZone(
    [property: Description("As the browser names it, such as “Europe/Vilnius”.")] string TimeZone);

internal sealed record SentEmailChoices(
    bool StreakReminder,
    bool WeeklySummary,
    bool BeenAway,
    [property: Description("As the browser names it, such as “Europe/Vilnius”. Null when the browser doesn’t know.")]
    string? TimeZone);
