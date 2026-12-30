using Gandrius.Application.Progress;

namespace Gandrius.Application.Accounts;

/// <summary>
/// With two steps, Google or an emailed code isn't enough. An authenticator app has to give a second code. A passkey is
/// enough by itself.
/// </summary>
public interface ITwoStepStore
{
    Task<bool> IsOnAsync(Guid learnerId, CancellationToken cancellationToken);

    /// <summary>Makes a secret for the app. Nothing changes until the app has shown that it has it.</summary>
    Task<NewAuthenticator> StartAsync(RememberedLearner learner, CancellationToken cancellationToken);

    /// <summary>Asks for the second step from now on, and ends all cookies.</summary>
    /// <param name="code">From the app.</param>
    /// <param name="secret">The one on the screen that asks.</param>
    Task<SwitchedOn> SwitchOnAsync(
        RememberedLearner learner, string code, string secret, DateTimeOffset now, CancellationToken cancellationToken);

    /// <summary>Forgets the app and the recovery codes, and ends all cookies. When it's off already, nothing changes.</summary>
    /// <returns>Null when this cookie had ended already.</returns>
    Task<SwitchedOff?> SwitchOffAsync(RememberedLearner learner, CancellationToken cancellationToken);
}

/// <param name="Secret">In base32, as people type it into an app.</param>
/// <param name="Address">The app shows it when someone has several accounts here.</param>
public sealed record NewAuthenticator(TwoStepOutcome Outcome, string? Secret = null, string? Address = null);

/// <param name="Learner">For the browser that asked, a learner whose cookie counts.</param>
/// <param name="RecoveryCodes">Each works once, instead of the app. Nobody can see them again.</param>
public sealed record SwitchedOn(
    TwoStepOutcome Outcome, RememberedLearner? Learner = null, IReadOnlyList<string>? RecoveryCodes = null);

/// <param name="Learner">For the browser that asked, a learner whose cookie counts.</param>
/// <param name="Addresses">Where to write to the owner. Empty when it was off already.</param>
public sealed record SwitchedOff(RememberedLearner Learner, IReadOnlyList<EmailAddress> Addresses);

public enum TwoStepOutcome
{
    Done,

    /// <summary>The code isn't the one that the app shows now.</summary>
    Wrong,

    /// <summary>Another tab or device started again, and got a new secret. An app with this one can't show the right code.</summary>
    Replaced,

    /// <summary>To change the app, it has to be switched off first.</summary>
    AlreadyOn,

    /// <summary>The cookie has ended meanwhile, or belongs to a guest.</summary>
    SignedOut,
}
