using Gandrius.Application.Admin;
using Gandrius.Infrastructure.Database;
using Microsoft.EntityFrameworkCore;

namespace Gandrius.Infrastructure.Admin;

internal sealed class MemberStore(GandriusDbContext database) : IMemberStore
{
    /// <summary>Whoever gives or takes a role waits for the one before. Always before a lock on a learner.</summary>
    public const long RolesLock = 7_201_004;

    /// <summary>Otherwise each request would write a row.</summary>
    private static readonly TimeSpan BetweenVisits = TimeSpan.FromMinutes(5);

    public async Task<Member?> FindAsync(Guid learnerId, CancellationToken cancellationToken) =>
        await database.Members.AsNoTracking()
            .SingleOrDefaultAsync(member => member.LearnerId == learnerId, cancellationToken) is { Role: { } role } found
        && MemberName.TryRead(found.Name, out var name)
            ? new Member(learnerId, name, role)
            : null;

    public Task NoteVisitAsync(Guid learnerId, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var at = now.ToUniversalTime();
        var limit = at - BetweenVisits;
        return database.Members
            .Where(member => member.LearnerId == learnerId && (member.LastHereAt == null || member.LastHereAt < limit))
            .ExecuteUpdateAsync(set => set.SetProperty(member => member.LastHereAt, at), cancellationToken);
    }

    public Task<MakeAdminOutcome> MakeAdminAsync(
        Guid learnerId, MemberName name, DateTimeOffset now, CancellationToken cancellationToken) =>
        database.InLockedTransactionAsync(
            RolesLock,
            async cancellation =>
            {
                if (await database.LockLearnerAsync(learnerId, cancellation) is not { DeletedAt: null } learner
                    || await database.Users.AsNoTracking().SingleOrDefaultAsync(
                        user => user.LearnerId == learnerId, cancellation) is not { } account)
                {
                    return MakeAdminOutcome.NoAccount;
                }

                if (!account.TwoFactorEnabled
                    && !await database.UserPasskeys.AnyAsync(passkey => passkey.UserId == account.Id, cancellation))
                {
                    return MakeAdminOutcome.NoKey;
                }

                var member = await database.Members.SingleOrDefaultAsync(
                    row => row.LearnerId == learnerId, cancellation);
                if (member?.Role is Role.Admin)
                {
                    return MakeAdminOutcome.IsAlready;
                }

                // Ends every cookie. Otherwise a request that began without the role could still add a key, with Google alone.
                learner.Stamp = Guid.NewGuid();
                database.Add(StoredChange.OfRole(now, by: null, learnerId, member?.Role, Role.Admin));
                if (member is null)
                {
                    member = new StoredMember
                    {
                        LearnerId = learnerId,
                        Name = name.Value,
                        Role = Role.Admin,
                        Since = now.ToUniversalTime(),
                        GivenBy = null,
                    };
                    database.Add(member);
                }
                else
                {
                    (member.Name, member.Role, member.Since, member.GivenBy) =
                        (name.Value, Role.Admin, now.ToUniversalTime(), null);
                }

                await database.SaveChangesAsync(cancellation);
                return MakeAdminOutcome.Made;
            },
            cancellationToken);
}
