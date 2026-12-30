using Gandrius.Application.Accounts;
using Gandrius.Application.Progress;
using Gandrius.Infrastructure.Tests.Progress;

namespace Gandrius.Infrastructure.Tests.Accounts;

/// <summary>Has two people who can sign in.</summary>
public abstract class AccountTest : ProgressTest
{
    protected static readonly ProvenIdentity Ona = new("google", "1001", "ona@example.com");
    protected static readonly ProvenIdentity Jonas = new("google", "1002", "jonas@example.com");

    protected Task<EraseResult> EraseAsync(Guid learner) =>
        RunAsync<IAccountStore, EraseResult>(accounts => accounts.EraseAsync(learner, Now, default));

    protected Task<bool> IsDeletedAsync(Guid learner) =>
        Database.QueryAsync<bool>($"SELECT deleted_at IS NOT NULL FROM progress.learners WHERE id = '{learner}'");

    protected async Task<RememberedLearner> SignInAsync(ProvenIdentity person, Guid? guest) =>
        (await RunAsync<IAccountStore, RememberedLearner?>(accounts => accounts.SignInAsync(person, guest, Now, default)))!;

    protected async Task<RememberedLearner> RememberAsync(GuestKey key)
    {
        await FindLearnerAsync(key);
        return (await RunAsync<ILearnerStore, RememberedLearner?>(learners => learners.FindAsync(key, default)))!;
    }

    protected Task<bool> IsStillValidAsync(RememberedLearner learner) =>
        RunAsync<ILearnerStore, bool>(learners => learners.IsStillValidAsync(learner, default));

    protected Task<GuestOutcome?> JoinAsync(RememberedLearner account, GuestKey guest, bool? add, bool hasUnsent = false, CheckedImport? import = null) =>
        RunAsync<IGuestJoiner, GuestOutcome?>(guests => guests.JoinAsync(account, guest, add, hasUnsent, import, Now, default));
}
