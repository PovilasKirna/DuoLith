using Gandrius.Application.Admin;
using Gandrius.Application.Progress;
using Gandrius.Infrastructure.Database;
using Microsoft.EntityFrameworkCore;

namespace Gandrius.Infrastructure.Admin;

internal sealed class KeyStore(GandriusDbContext database) : IKeyStore
{
    /// <summary>A key that was forgotten somewhere shouldn't work for ever.</summary>
    private static readonly TimeSpan Lifetime = TimeSpan.FromDays(90);

    /// <summary>Otherwise each request would write a row.</summary>
    private static readonly TimeSpan BetweenUses = TimeSpan.FromMinutes(5);

    private static readonly Role?[] RolesWithKeys =
        [.. Enum.GetValues<Role>().Where(role => Rights.Of(role).Contains(Right.UseClaude)).Select(role => (Role?)role)];

    public async Task<IReadOnlyList<MadeKey>> ListAsync(DateTimeOffset now, CancellationToken cancellationToken) =>
        await (from key in Working(now)
               join member in database.Members on key.LearnerId equals member.LearnerId
               orderby key.MadeAt descending, key.Id
               select new MadeKey(key.Id, key.Name, member.Name, key.MadeAt, key.LastUsedAt, key.EndsAt))
            .ToListAsync(cancellationToken);

    public Task<MadeKey?> AddAsync(
        RememberedLearner owner, KeyName name, ClaudeKey key, DateTimeOffset now, CancellationToken cancellationToken) =>
        // A change of roles ends the keys that are there. One that is just being made would escape it.
        database.InLockedTransactionAsync(
            MemberStore.RolesLock,
            async cancellation =>
            {
                var at = now.ToUniversalTime();
                // A key from before the role never works, also when the role came while this waited.
                var ownerName = await database.Members
                    .Where(member => member.LearnerId == owner.Id
                        && RolesWithKeys.Contains(member.Role) && member.Since <= at)
                    .Select(member => member.Name).SingleOrDefaultAsync(cancellation);
                if (ownerName is null)
                {
                    return null;
                }

                var row = database.Add(new StoredKey
                {
                    Id = Guid.CreateVersion7(at),
                    LearnerId = owner.Id,
                    Name = name.Value,
                    Hash = key.Hash,
                    Stamp = owner.Stamp,
                    MadeAt = at,
                    EndsAt = at + Lifetime,
                }).Entity;
                await database.SaveChangesAsync(cancellation);
                return new MadeKey(row.Id, row.Name, ownerName, row.MadeAt, row.LastUsedAt, row.EndsAt);
            },
            cancellationToken);

    public Task EndAsync(Guid id, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var at = now.ToUniversalTime();
        return database.Keys.Where(key => key.Id == id && key.EndedAt == null)
            .ExecuteUpdateAsync(set => set.SetProperty(key => key.EndedAt, at), cancellationToken);
    }

    public async Task<KeyHolder?> UseAsync(ClaudeKey key, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var hash = key.Hash;
        var found = await (from row in Working(now)
                           where row.Hash == hash
                           join member in database.Members on row.LearnerId equals member.LearnerId
                           select new { row.Id, row.LearnerId, member.Name, member.Role })
            .SingleOrDefaultAsync(cancellationToken);
        if (found is not { Role: { } role } || !MemberName.TryRead(found.Name, out var name))
        {
            return null;
        }

        var at = now.ToUniversalTime();
        var limit = at - BetweenUses;
        await database.Keys
            .Where(row => row.Id == found.Id && (row.LastUsedAt == null || row.LastUsedAt < limit))
            .ExecuteUpdateAsync(set => set.SetProperty(row => row.LastUsedAt, at), cancellationToken);
        return new KeyHolder(found.Id, new Member(found.LearnerId, name, role));
    }

    /// <summary>
    /// The owner is looked at each time, as for the panel. A change of their role ends the key, but during a deployment the
    /// version from before keys still runs, and doesn't do that. So the key also has to be newer than the role.
    /// </summary>
    private IQueryable<StoredKey> Working(DateTimeOffset now)
    {
        var at = now.ToUniversalTime();
        return from key in database.Keys.AsNoTracking()
               where key.EndedAt == null && key.EndsAt > at
               join learner in database.Learners on key.LearnerId equals learner.Id
               where learner.Stamp == key.Stamp
               join member in database.Members on key.LearnerId equals member.LearnerId
               where RolesWithKeys.Contains(member.Role) && member.Since <= key.MadeAt
               select key;
    }
}
