using Gandrius.Application.Progress;

namespace Gandrius.Application.Accounts;

/// <summary>Stops asking for the second step, and then tells the owner.</summary>
public sealed class SwitchOffTwoSteps(ITwoStepStore twoSteps, IAccountEmails emails, TimeProvider clock)
{
    /// <param name="where">The browser it came from, in words.</param>
    /// <returns>For the browser that asked, a learner whose cookie counts. Null when its cookie had ended already.</returns>
    public async Task<RememberedLearner?> ExecuteAsync(RememberedLearner learner, string where)
    {
        // Like deleting, it goes on when the browser hangs up, so that the owner always hears about it.
        var now = clock.GetUtcNow();
        if (await twoSteps.SwitchOffAsync(learner, CancellationToken.None) is not { } off)
        {
            return null;
        }

        await emails.SendTwoStepOffAsync(off.Addresses, now, where);
        return off.Learner;
    }
}
