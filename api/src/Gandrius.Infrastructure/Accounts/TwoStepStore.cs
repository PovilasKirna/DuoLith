using Gandrius.Application.Accounts;
using Gandrius.Application.Progress;
using Gandrius.Infrastructure.Database;
using Gandrius.Infrastructure.Progress;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Gandrius.Infrastructure.Accounts;

internal sealed class TwoStepStore(
    GandriusDbContext database, UserManager<Account> accounts, SecondStepCheck check, IAccountStore store) : ITwoStepStore
{
    private const int RecoveryCodes = 10;

    public Task<bool> IsOnAsync(Guid learnerId, CancellationToken cancellationToken) =>
        database.Users.AnyAsync(account => account.LearnerId == learnerId && account.TwoFactorEnabled, cancellationToken);

    public Task<NewAuthenticator> StartAsync(RememberedLearner learner, CancellationToken cancellationToken) =>
        database.InTransactionAsync(
            async cancellation =>
            {
                if (await LockAsync(learner, cancellation) is not (_, { } account))
                {
                    return new NewAuthenticator(TwoStepOutcome.SignedOut);
                }

                // A new secret would lock out the app that they have.
                if (account.TwoFactorEnabled)
                {
                    return new NewAuthenticator(TwoStepOutcome.AlreadyOn);
                }

                AccountStore.Check(await accounts.ResetAuthenticatorKeyAsync(account));
                var ways = await store.FindWaysToSignInAsync(learner.Id, cancellation);
                return new NewAuthenticator(
                    TwoStepOutcome.Done,
                    await accounts.GetAuthenticatorKeyAsync(account),
                    ways.Select(way => way.Address).FirstOrDefault(address => address is not null));
            },
            cancellationToken);

    public Task<SwitchedOn> SwitchOnAsync(
        RememberedLearner learner, string code, string secret, DateTimeOffset now, CancellationToken cancellationToken) =>
        database.InTransactionAsync(
            async cancellation =>
            {
                if (await LockAsync(learner, cancellation) is not ({ } row, { } account))
                {
                    return new SwitchedOn(TwoStepOutcome.SignedOut);
                }

                if (account.TwoFactorEnabled)
                {
                    return new SwitchedOn(TwoStepOutcome.AlreadyOn);
                }

                var digits = string.Concat(code.Where(char.IsAsciiDigit));
                if (!await check.IsFromAppAsync(account, digits, now, cancellation))
                {
                    var isCurrent = await accounts.GetAuthenticatorKeyAsync(account) == secret;
                    return new SwitchedOn(isCurrent ? TwoStepOutcome.Wrong : TwoStepOutcome.Replaced);
                }

                AccountStore.Check(await accounts.SetTwoFactorEnabledAsync(account, true));
                var codes = await accounts.GenerateNewTwoFactorRecoveryCodesAsync(account, RecoveryCodes);
                return new SwitchedOn(TwoStepOutcome.Done, await SignOutOthersAsync(row, cancellation), [.. codes!]);
            },
            cancellationToken);

    public Task<RemovedKey> SwitchOffAsync(RememberedLearner learner, CancellationToken cancellationToken) =>
        database.InTransactionAsync(
            async cancellation =>
            {
                if (await LockAsync(learner, cancellation) is not ({ } row, { } account))
                {
                    return new RemovedKey(RemoveKeyOutcome.SignedOut);
                }

                if (!account.TwoFactorEnabled)
                {
                    return new RemovedKey(RemoveKeyOutcome.Removed, learner);
                }

                if ((await accounts.GetPasskeysAsync(account)).Count == 0
                    && await database.HasRoleAsync(learner.Id, cancellation))
                {
                    return new RemovedKey(RemoveKeyOutcome.IsLastOfMember);
                }

                AccountStore.Check(await accounts.SetTwoFactorEnabledAsync(account, false));
                AccountStore.Check(await accounts.ResetAccessFailedCountAsync(account));
                AccountStore.Check(await accounts.SetLockoutEndDateAsync(account, null));
                await database.UserTokens.Where(token => token.UserId == account.Id).ExecuteDeleteAsync(cancellation);
                var ways = await store.FindWaysToSignInAsync(learner.Id, cancellation);
                return new RemovedKey(
                    RemoveKeyOutcome.Removed,
                    await SignOutOthersAsync(row, cancellation),
                    AccountStore.AddressesOf(ways));
            },
            cancellationToken);

    /// <returns>Nobody when this cookie has ended.</returns>
    private async Task<(Learner?, Account?)> LockAsync(RememberedLearner learner, CancellationToken cancellationToken)
    {
        var row = await database.LockLearnerAsync(learner.Id, cancellationToken);
        return row?.Stamp == learner.Stamp
            ? (row, await database.Users.SingleOrDefaultAsync(user => user.LearnerId == learner.Id, cancellationToken))
            : (null, null);
    }

    private async Task<RememberedLearner> SignOutOthersAsync(Learner learner, CancellationToken cancellationToken)
    {
        learner.Stamp = Guid.NewGuid();
        await database.SaveChangesAsync(cancellationToken);
        return new RememberedLearner(learner.Id, learner.Stamp);
    }
}
