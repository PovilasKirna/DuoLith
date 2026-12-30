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
        emails.MapPatch("/", SaveAsync)
            .WithName("SaveEmailChoices")
            .WithSummary("Switches emails on and off, and says which are on then. The ones that aren't sent stay as they are.");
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

        return TypedResults.Ok(await FindAsync(current.Id, accounts, emails, cancellationToken));
    }

    /// <param name="learner">Whose account was on the screen. Another tab can have signed in someone else.</param>
    private static async Task<Results<Ok<EmailChoicesResponse>, ProblemHttpResult>> SaveAsync(
        SentEmailChange sent,
        HttpContext context,
        IAccountStore accounts,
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
        var change = new EmailChange(sent.StreakReminder, sent.WeeklySummary, sent.BeenAway, zone);
        return await emails.SaveAsync(current, change, clock.GetUtcNow(), cancellationToken)
            ? TypedResults.Ok(await FindAsync(current.Id, accounts, emails, cancellationToken))
            : RecentSignIn.NobodySignedIn();
    }

    private static async Task<EmailChoicesResponse> FindAsync(
        Guid learnerId, IAccountStore accounts, IEmailChoiceStore emails, CancellationToken cancellationToken)
    {
        var ways = await accounts.FindWaysToSignInAsync(learnerId, cancellationToken);
        var choices = await emails.FindAsync(learnerId, cancellationToken);
        return new EmailChoicesResponse(
            ReminderAddress.Of(ways)?.Value,
            choices.StreakReminder,
            choices.WeeklySummary,
            choices.BeenAway,
            choices.TimeZone);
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

internal sealed record SentEmailChange(
    [property: Description("Null, or left out, when it stays as it is. Like the other two.")] bool? StreakReminder = null,
    bool? WeeklySummary = null,
    bool? BeenAway = null,
    [property: Description("As the browser names it, such as “Europe/Vilnius”. Null when the browser doesn’t know.")]
    string? TimeZone = null);
