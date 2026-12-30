using Gandrius.Application.Accounts;
using Microsoft.Extensions.Logging;

namespace Gandrius.Application.Reminders;

/// <summary>One run, every hour: finds the people whose time it is, and writes to them. See docs/design/reminders.md.</summary>
/// <param name="kinds">In the order in which they go out.</param>
public sealed partial class SendReminders(
    IEnumerable<IReminder> kinds,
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

    /// <returns>How many emails were sent.</returns>
    public async Task<int> ExecuteAsync(CancellationToken cancellationToken)
    {
        var sent = 0;
        if (!emails.CanSend)
        {
            return sent;
        }

        foreach (var kind in kinds)
        {
            foreach (var person in await reminders.FindRecipientsAsync(kind.Kind, cancellationToken))
            {
                cancellationToken.ThrowIfCancellationRequested();
                EmailAnswer? answer;
                try
                {
                    answer = await RemindAsync(kind, person, cancellationToken);
                }
                catch (Exception error) when (!cancellationToken.IsCancellationRequested)
                {
                    // The others still get theirs.
                    LogFailed(error, kind.Kind);
                    continue;
                }

                sent += answer?.Outcome is EmailOutcome.Sent ? 1 : 0;
                if (answer is not null && HasToStop(answer, sent))
                {
                    return sent;
                }
            }
        }

        return sent;
    }

    /// <returns>Null when they don't need one.</returns>
    private async Task<EmailAnswer?> RemindAsync(
        IReminder kind, Recipient person, CancellationToken cancellationToken)
    {
        // Right before sending, because they can finish a lesson at any moment. And a long run can go on after their evening.
        var now = clock.GetUtcNow();
        var local = LocalTime.In(person.TimeZone, now);
        if (await kind.FindAsync(person, local, cancellationToken) is not { } due
            || ReminderAddress.Of(await accounts.FindWaysToSignInAsync(person.LearnerId, cancellationToken)) is not { } address
            || !await reminders.NoteAsync(person.UserId, kind.Kind, due.Day, now, cancellationToken))
        {
            return null;
        }

        // From here on, it's finished also when the run is stopped. Otherwise nobody knows whether it went out.
        var answer = await emails.SendAsync(address, due.Email, person.OffKey, CancellationToken.None);
        if (answer.Outcome is EmailOutcome.Refused or EmailOutcome.NoneLeft)
        {
            await reminders.ForgetAsync(person.UserId, kind.Kind, due.Day, CancellationToken.None);
        }

        return answer;
    }

    private bool HasToStop(EmailAnswer answer, int sent)
    {
        if (answer.Outcome is EmailOutcome.Unknown)
        {
            // The service is probably down. Going on would lose everyone's reminder of today, one after the other.
            LogNoAnswer(sent);
            return true;
        }

        if (answer is { Outcome: EmailOutcome.NoneLeft }
            or { UsedToday: >= DailyLimit }
            or { UsedThisMonth: >= MonthlyLimit })
        {
            LogStopped(sent, answer.UsedToday, answer.UsedThisMonth);
            return true;
        }

        return false;
    }

    [LoggerMessage(LogLevel.Error, "A {Kind} email failed. The run goes on with the next one")]
    private partial void LogFailed(Exception error, EmailKind kind);

    [LoggerMessage(LogLevel.Warning, "Stopped after {Sent} reminders, because the last one got no clear answer")]
    private partial void LogNoAnswer(int sent);

    [LoggerMessage(
        LogLevel.Warning,
        "Stopped after {Sent} reminders, to leave the rest for sign-in codes. Used today: {UsedToday}, this month: {UsedThisMonth}")]
    private partial void LogStopped(int sent, int? usedToday, int? usedThisMonth);
}
