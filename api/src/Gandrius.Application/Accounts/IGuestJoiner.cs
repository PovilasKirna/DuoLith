using Gandrius.Application.Progress;

namespace Gandrius.Application.Accounts;

public interface IGuestJoiner
{
    /// <summary>
    /// Settles what happens to the guest of a browser where someone has signed in to an account that already existed. If they
    /// join, their history is copied to the account and the totals are worked out again. The account keeps its own settings.
    /// Either way the guest key ends, and the guest is marked as deleted with everything they had. Asking again changes
    /// nothing and gives the same answer.
    /// </summary>
    /// <param name="add">
    /// Whether to add their progress to the account, or null as long as the learner hasn't been asked. A guest without
    /// progress joins without a question.
    /// </param>
    /// <param name="hasUnsent">Whether the browser still has progress of theirs that isn't here yet.</param>
    /// <param name="import">
    /// Totals from before there were events, when they aren't here yet. They're only used with a yes, and only for a guest
    /// without a history.
    /// </param>
    /// <returns>Null when the cookie doesn't count any more.</returns>
    Task<GuestOutcome?> JoinAsync(
        RememberedLearner account,
        GuestKey guest,
        bool? add,
        bool hasUnsent,
        CheckedImport? import,
        DateTimeOffset now,
        CancellationToken cancellationToken);
}

public enum GuestOutcome
{
    /// <summary>Nothing has changed yet. The learner has to say whether to add the progress.</summary>
    Ask,

    Joined,

    /// <summary>Also when the guest belongs to another account, or was erased.</summary>
    LeftOut,

    /// <summary>The cookie is a guest's, so there's nothing to join. The key still counts.</summary>
    NoAccount,
}
