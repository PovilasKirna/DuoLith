using Gandrius.Application.Progress;

namespace Gandrius.Application.Accounts;

/// <summary>Stops asking for the second step, and then tells the owner.</summary>
public sealed class SwitchOffTwoSteps(ITwoStepStore twoSteps, IAccountEmails emails, TimeProvider clock)
{
    /// <param name="where">The browser it came from, in words.</param>
    public async Task<RemovedKey> ExecuteAsync(RememberedLearner learner, string where)
    {
        // Like deleting, it goes on when the browser hangs up, so that the owner always hears about it.
        var now = clock.GetUtcNow();
        var removed = await twoSteps.SwitchOffAsync(learner, CancellationToken.None);
        if (removed.Addresses is { } addresses)
        {
            await emails.SendTwoStepOffAsync(addresses, now, where);
        }

        return removed;
    }
}
