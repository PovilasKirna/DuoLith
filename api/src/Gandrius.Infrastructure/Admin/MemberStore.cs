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
}
