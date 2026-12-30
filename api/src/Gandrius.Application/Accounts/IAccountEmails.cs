namespace Gandrius.Application.Accounts;

/// <summary>The emails that signing in needs, and the ones about the account. They can't be switched off.</summary>
public interface IAccountEmails
{
    /// <summary>
    /// False when there's no key for the service that sends them. Then nobody can sign in with a code.
    /// </summary>
    bool CanSend { get; }

    /// <returns>False when the email couldn't be sent. The reason is in the log.</returns>
    Task<bool> SendCodeAsync(EmailAddress address, string digits, CancellationToken cancellationToken);

    /// <summary>
    /// Tells the owner that their account was deleted, at every address that we know, so that nobody can hide it by adding
    /// an address of their own. When it can't be sent, only the log says so.
    /// </summary>
    /// <param name="where">The browser it came from, in words.</param>
    Task SendDeletedAsync(IReadOnlyList<EmailAddress> addresses, DateTimeOffset at, string where);
}
