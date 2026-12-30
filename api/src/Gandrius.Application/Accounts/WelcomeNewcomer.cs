using Microsoft.Extensions.Logging;

namespace Gandrius.Application.Accounts;

/// <summary>Writes to someone who has just made an account. Once, because nobody misses it.</summary>
public sealed partial class WelcomeNewcomer(
    IAccountEmails emails, TimeProvider clock, ILogger<WelcomeNewcomer> logger)
{
    /// <summary>They are waiting to be signed in, and an email can take much longer when the service has a problem.</summary>
    private static readonly TimeSpan Patience = TimeSpan.FromSeconds(3);

    /// <summary>It never fails, because the account is there already.</summary>
    public async Task ExecuteAsync(ProvenIdentity person)
    {
        if (!emails.CanSend
            || !EmailAddress.TryRead(person.Way == WayToSignIn.Email ? person.Id : person.VerifiedEmail, out var address))
        {
            return;
        }

        try
        {
            using var patience = new CancellationTokenSource(Patience, clock);
            await emails.SendWelcomeAsync(address, patience.Token);
        }
        catch (Exception error)
        {
            LogNotSent(error);
        }
    }

    [LoggerMessage(LogLevel.Warning, "The welcome email may not have been sent")]
    private partial void LogNotSent(Exception error);
}
