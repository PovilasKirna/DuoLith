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

    /// <summary>For someone who has just made an account.</summary>
    Task SendWelcomeAsync(EmailAddress address, CancellationToken cancellationToken);

    /// <summary>
    /// Tells the owner that their account was deleted, at every address that we know, so that nobody can hide it by adding
    /// an address of their own. When it can't be sent, only the log says so.
    /// </summary>
    /// <param name="where">The browser it came from, in words.</param>
    Task SendDeletedAsync(IReadOnlyList<EmailAddress> addresses, DateTimeOffset at, string where);

    /// <summary>The same for a new way to sign in.</summary>
    /// <param name="way">"Google", or the address that gets codes from now on.</param>
    /// <param name="where">The browser it came from, in words.</param>
    Task SendWayAddedAsync(IReadOnlyList<EmailAddress> addresses, string way, DateTimeOffset at, string where);

    /// <summary>The same for a new passkey.</summary>
    /// <param name="where">The browser it came from, in words.</param>
    Task SendPasskeyAddedAsync(IReadOnlyList<EmailAddress> addresses, DateTimeOffset at, string where);

    /// <summary>The same when nobody asks for the second step any more.</summary>
    /// <param name="where">The browser it came from, in words.</param>
    Task SendTwoStepOffAsync(IReadOnlyList<EmailAddress> addresses, DateTimeOffset at, string where);

    /// <summary>The same when someone signed in with a recovery code.</summary>
    /// <param name="left">How many the account still has.</param>
    /// <param name="where">The browser it came from, in words.</param>
    Task SendRecoveryCodeUsedAsync(IReadOnlyList<EmailAddress> addresses, int left, DateTimeOffset at, string where);
}
