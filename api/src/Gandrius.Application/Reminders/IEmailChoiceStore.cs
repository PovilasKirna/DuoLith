using Gandrius.Application.Progress;

namespace Gandrius.Application.Reminders;

public interface IEmailChoiceStore
{
    Task<EmailChoices> FindAsync(Guid learnerId, CancellationToken cancellationToken);

    /// <summary>An email that was on already keeps the time when it was switched on.</summary>
    /// <returns>False when the learner has no account, or this cookie has ended.</returns>
    Task<bool> SaveAsync(
        RememberedLearner learner, EmailChoices choices, DateTimeOffset now, CancellationToken cancellationToken);

    /// <summary>For someone who travels. Does nothing when they have no email switched on.</summary>
    Task MoveAsync(Guid learnerId, string timeZone, CancellationToken cancellationToken);

    /// <summary>For the links in the emails, without signing in. Does nothing when nobody has this key.</summary>
    Task SwitchOffAsync(byte[] offKey, IReadOnlyCollection<EmailKind> kinds, CancellationToken cancellationToken);
}
