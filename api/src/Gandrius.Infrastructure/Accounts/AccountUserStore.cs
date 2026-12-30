using Gandrius.Infrastructure.Database;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;

namespace Gandrius.Infrastructure.Accounts;

/// <summary>
/// Identity's own store saves the secret of the authenticator app and the recovery codes as they are. Here, whoever has a
/// copy of the database can't read them. They're encrypted with the keys for the cookies.
/// </summary>
internal sealed class AccountUserStore(GandriusDbContext database, IDataProtectionProvider protection)
    : UserOnlyStore<Account, GandriusDbContext, Guid>(database)
{
    public override Task SetTokenAsync(
        Account user, string loginProvider, string name, string? value, CancellationToken cancellationToken) =>
        base.SetTokenAsync(
            user, loginProvider, name, value is null ? null : ProtectorFor(user).Protect(value), cancellationToken);

    public override async Task<string?> GetTokenAsync(
        Account user, string loginProvider, string name, CancellationToken cancellationToken) =>
        await base.GetTokenAsync(user, loginProvider, name, cancellationToken) is { } value
            ? ProtectorFor(user).Unprotect(value)
            : null;

    /// <summary>One person's secret is worth nothing in another account.</summary>
    private IDataProtector ProtectorFor(Account user) =>
        protection.CreateProtector("Gandrius.Tokens", user.Id.ToString());
}
