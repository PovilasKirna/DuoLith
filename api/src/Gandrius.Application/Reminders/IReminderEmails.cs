using Gandrius.Application.Accounts;

namespace Gandrius.Application.Reminders;

public interface IReminderEmails
{
    /// <summary>False when there's no key for the service that sends them.</summary>
    bool CanSend { get; }

    /// <param name="offKey">For the links that switch emails off.</param>
    Task<EmailAnswer> SendAsync(
        EmailAddress address, ReminderEmail email, byte[] offKey, CancellationToken cancellationToken);
}

/// <param name="UsedToday">Emails that the service has counted today, sign-in codes too. Null when it didn't say.</param>
public sealed record EmailAnswer(EmailOutcome Outcome, int? UsedToday = null, int? UsedThisMonth = null);

public enum EmailOutcome
{
    Sent,

    /// <summary>It surely didn't go out. The reason is in the log.</summary>
    Refused,

    /// <summary>All emails of the day or the month are used up.</summary>
    NoneLeft,

    /// <summary>There was no clear answer, so it may have gone out.</summary>
    Unknown,
}
