namespace Gandrius.Application.Accounts;

/// <summary>The emails that signing in needs. They can't be switched off.</summary>
public interface IAccountEmails
{
    /// <summary>
    /// False when there's no key for the service that sends them. Then nobody can sign in with a code.
    /// </summary>
    bool CanSend { get; }

    /// <returns>False when the email couldn't be sent. The reason is in the log.</returns>
    Task<bool> SendCodeAsync(EmailAddress address, string digits, CancellationToken cancellationToken);
}
