using Gandrius.Application.Progress;

namespace Gandrius.Application.Reminders;

public interface IEmailChoiceStore
{
    Task<EmailChoices> FindAsync(Guid learnerId, CancellationToken cancellationToken);

    /// <summary>An email that was on already keeps the time when it was switched on.</summary>
    /// <returns>False when the learner has no account, or this cookie has ended.</returns>
    Task<bool> SaveAsync(
        RememberedLearner learner, EmailChoices choices, DateTimeOffset now, CancellationToken cancellationToken);
}
