using Gandrius.Application.Accounts;
using Microsoft.AspNetCore.Identity;

namespace Gandrius.Infrastructure.Accounts;

/// <summary>Checks a code from the authenticator app, or a recovery code. Identity counts the wrong ones.</summary>
internal sealed class SecondStepCheck(UserManager<Account> accounts, UsedAnswers used)
{
    /// <summary>
    /// Whoever comes this far has the person's Google account or email already. With 5 tries an hour, guessing one of the few
    /// codes that work at a time takes years.
    /// </summary>
    public static void Configure(LockoutOptions options) =>
        (options.MaxFailedAccessAttempts, options.DefaultLockoutTimeSpan) = (5, TimeSpan.FromHours(1));

    /// <summary>The account's learner has to be locked, so that tries at the same time all count.</summary>
    /// <param name="typed">With or without spaces and the dash.</param>
    /// <returns>With a recovery code, also how many are left.</returns>
    public async Task<(SecondStepOutcome Outcome, int? CodesLeft)> CheckAsync(
        Account account, string typed, DateTimeOffset now, CancellationToken cancellationToken)
    {
        if (await accounts.IsLockedOutAsync(account))
        {
            return (SecondStepOutcome.Locked, null);
        }

        var code = string.Concat(typed.Where(char.IsAsciiLetterOrDigit)).ToUpperInvariant();
        var isRecoveryCode = code.Length == 10;
        var isRight = isRecoveryCode
            ? (await accounts.RedeemTwoFactorRecoveryCodeAsync(account, $"{code[..5]}-{code[5..]}")).Succeeded
            : await IsFromAppAsync(account, code, now, cancellationToken);
        if (isRight)
        {
            AccountStore.Check(await accounts.ResetAccessFailedCountAsync(account));
            return (SecondStepOutcome.SignedIn, isRecoveryCode ? await accounts.CountRecoveryCodesAsync(account) : null);
        }

        AccountStore.Check(await accounts.AccessFailedAsync(account));
        return (await accounts.IsLockedOutAsync(account) ? SecondStepOutcome.Locked : SecondStepOutcome.Wrong, null);
    }

    /// <summary>
    /// Each code works once. Identity reads it as a number, so with another length, a used one would be right again.
    /// </summary>
    public async Task<bool> IsFromAppAsync(
        Account account, string code, DateTimeOffset now, CancellationToken cancellationToken) =>
        code.Length == 6
        && await accounts.VerifyTwoFactorTokenAsync(account, TokenOptions.DefaultAuthenticatorProvider, code)
        && await used.UseUpAsync($"{account.Id} {code}", now, cancellationToken);
}
