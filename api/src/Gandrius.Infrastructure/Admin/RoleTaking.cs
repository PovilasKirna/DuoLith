using Gandrius.Application.Admin;
using Gandrius.Infrastructure.Database;
using Microsoft.EntityFrameworkCore;

namespace Gandrius.Infrastructure.Admin;

/// <summary>For an admin who takes a role away, and for an account that goes.</summary>
internal static class RoleTaking
{
    /// <summary>Only with <see cref="MemberStore.RolesLock"/>.</summary>
    /// <returns>Null when they had none.</returns>
    public static async Task<(StoredMember Member, Role Before)?> TakeRoleAsync(
        this GandriusDbContext database, Guid learnerId, Guid? by, DateTimeOffset at, CancellationToken cancellationToken)
    {
        if (await database.Members.SingleOrDefaultAsync(row => row.LearnerId == learnerId, cancellationToken)
            is not { Role: { } role } member)
        {
            return null;
        }

        (member.Role, member.Since, member.GivenBy) = (null, at.ToUniversalTime(), by);
        database.Add(StoredChange.OfRole(at, by, learnerId, role, after: null));
        await database.SaveChangesAsync(cancellationToken);
        await database.EndKeysAsync(learnerId, at, cancellationToken);
        return (member, role);
    }

    /// <summary>
    /// For whoever gets another role. Their keys for Claude stay ended, also when they get the old role back. Only with
    /// <see cref="MemberStore.RolesLock"/>.
    /// </summary>
    public static Task EndKeysAsync(
        this GandriusDbContext database, Guid learnerId, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var at = now.ToUniversalTime();
        return database.Keys.Where(key => key.LearnerId == learnerId && key.EndedAt == null)
            .ExecuteUpdateAsync(set => set.SetProperty(key => key.EndedAt, at), cancellationToken);
    }
}
