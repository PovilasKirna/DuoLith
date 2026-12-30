using System.Collections.Immutable;
using Gandrius.Application.Accounts;
using Gandrius.Domain.Progress;
using Microsoft.Extensions.Logging;

namespace Gandrius.Application.Reminders;

/// <summary>One run, every hour: finds the people whose time it is, and writes to them. See docs/design/reminders.md.</summary>
public sealed partial class SendReminders(
    IReminderStore reminders,
    IAccountStore accounts,
    IReminderEmails emails,
    TimeProvider clock,
    ILogger<SendReminders> logger)
{
    /// <summary>From here on, the emails of the day are for sign-in codes. The free plan has 100.</summary>
    private const int DailyLimit = 50;

    /// <summary>Of 3,000.</summary>
    private const int MonthlyLimit = 2500;

    private const int ShortestStreak = 2;

    private static readonly TimeOnly StreakFrom = new(19, 0);
    private static readonly TimeOnly StreakUntil = new(22, 0);

    /// <returns>How many emails were sent.</returns>
    public async Task<int> ExecuteAsync(CancellationToken cancellationToken)
    {
        if (!emails.CanSend)
        {
            return 0;
        }

        var sent = 0;
        foreach (var person in await reminders.FindRecipientsAsync(EmailKind.StreakReminder, cancellationToken))
        {
            cancellationToken.ThrowIfCancellationRequested();
            EmailAnswer? answer;
            try
            {
                answer = await RemindOfStreakAsync(person, cancellationToken);
            }
            catch (Exception error) when (!cancellationToken.IsCancellationRequested)
            {
                // The others still get theirs.
                LogFailed(error);
                continue;
            }

            sent += answer?.Outcome is EmailOutcome.Sent ? 1 : 0;
            if (answer?.Outcome is EmailOutcome.Unknown)
            {
                // The service is probably down. Going on would lose everyone's reminder of today, one after the other.
                LogNoAnswer(sent);
                break;
            }

            if (answer is { Outcome: EmailOutcome.NoneLeft }
                or { UsedToday: >= DailyLimit }
                or { UsedThisMonth: >= MonthlyLimit })
            {
                LogStopped(sent, answer.UsedToday, answer.UsedThisMonth);
                break;
            }
        }

        return sent;
    }

    /// <returns>Null when they don't need one.</returns>
    private async Task<EmailAnswer?> RemindOfStreakAsync(
        Recipient person, CancellationToken cancellationToken)
    {
        // A run can take long enough for someone's evening to end.
        var now = clock.GetUtcNow();
        var local = LocalTime.In(person.TimeZone, now);
        if (!TimeOnly.FromDateTime(local.DateTime).IsBetween(StreakFrom, StreakUntil))
        {
            return null;
        }

        // Right before sending, because they can finish a lesson at any moment.
        var today = DateOnly.FromDateTime(local.DateTime);
        var xp = await reminders.FindXpByDayAsync(person.LearnerId, cancellationToken);
        var progress = LearnerProgress.Blank with { XpByDay = xp.ToImmutableDictionary() };
        var days = progress.StreakOn(today);
        if (progress.XpOn(today) > 0
            || days < ShortestStreak
            || ReminderAddress.Of(await accounts.FindWaysToSignInAsync(person.LearnerId, cancellationToken)) is not { } address
            || !await reminders.NoteAsync(person.UserId, EmailKind.StreakReminder, today, now, cancellationToken))
        {
            return null;
        }

        // From here on, it's finished also when the run is stopped. Otherwise nobody knows whether it went out.
        var answer = await emails.SendStreakAsync(address, days, person.OffKey, CancellationToken.None);
        if (answer.Outcome is EmailOutcome.Refused or EmailOutcome.NoneLeft)
        {
            await reminders.ForgetAsync(person.UserId, EmailKind.StreakReminder, today, CancellationToken.None);
        }

        return answer;
    }

    [LoggerMessage(LogLevel.Error, "A reminder failed. The run goes on with the next one")]
    private partial void LogFailed(Exception error);

    [LoggerMessage(LogLevel.Warning, "Stopped after {Sent} reminders, because the last one got no clear answer")]
    private partial void LogNoAnswer(int sent);

    [LoggerMessage(
        LogLevel.Warning,
        "Stopped after {Sent} reminders, to leave the rest for sign-in codes. Used today: {UsedToday}, this month: {UsedThisMonth}")]
    private partial void LogStopped(int sent, int? usedToday, int? usedThisMonth);
}
