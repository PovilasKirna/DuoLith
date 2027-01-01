using Gandrius.Application.Accounts;
using Gandrius.Application.Admin;
using Gandrius.Infrastructure.Accounts;
using Gandrius.Infrastructure.Database;
using Microsoft.EntityFrameworkCore;

namespace Gandrius.Infrastructure.Admin;

internal sealed class PeopleStore(GandriusDbContext database, IAccountStore accounts) : IPeopleStore
{
    public async Task<IReadOnlyList<PersonWithRole>> ListAsync(CancellationToken cancellationToken)
    {
        var rows = await database.Members.AsNoTracking().Where(row => row.Role != null)
            .LeftJoin(
                database.Members,
                row => row.GivenBy,
                giver => giver.LearnerId,
                (row, giver) => new { Row = row, GivenBy = giver == null ? null : giver.Name })
            .OrderBy(each => each.Row.Since).ThenBy(each => each.Row.LearnerId)
            .ToListAsync(cancellationToken);
        var addresses = await ReadAddressesAsync([.. rows.Select(each => each.Row.LearnerId)], cancellationToken);
        return
        [
            .. rows.Select(each => new PersonWithRole(
                new Member(each.Row.LearnerId, NameOf(each.Row), each.Row.Role!.Value),
                [.. addresses[each.Row.LearnerId]],
                each.Row.Since,
                each.GivenBy,
                each.Row.LastHereAt)),
        ];
    }

    public async Task<IReadOnlyList<FoundPerson>> FindAsync(EmailAddress address, CancellationToken cancellationToken)
    {
        var ids = (await accounts.FindByAddressAsync(address.Value, cancellationToken))
            .Select(learner => learner.Id).ToList();

        // From here on, only what this finds counts. Someone can have deleted or erased their account in between.
        var found = await (from user in database.Users
                           where ids.Contains(user.LearnerId)
                           join learner in database.Learners on user.LearnerId equals learner.Id
                           where learner.DeletedAt == null
                           join member in database.Members on learner.Id equals member.LearnerId into members
                           from member in members.DefaultIfEmpty()
                           orderby learner.CreatedAt
                           select new
                           {
                               learner.Id,
                               learner.CreatedAt,
                               learner.LastSeenAt,
                               HasPasskey = database.UserPasskeys.Any(passkey => passkey.UserId == user.Id),
                               user.TwoFactorEnabled,
                               Name = member == null ? null : member.Name,
                               Role = member == null ? null : member.Role,
                           }).ToListAsync(cancellationToken);
        var addresses = await ReadAddressesAsync(ids, cancellationToken);
        return
        [
            .. found.Select(person => new FoundPerson(
                person.Id,
                [.. addresses[person.Id]],
                person.CreatedAt,
                person.LastSeenAt,
                person.HasPasskey,
                person.TwoFactorEnabled,
                person.Name,
                person.Role)),
        ];
    }

    public Task<RoleChange> GiveRoleAsync(
        Guid? by, Guid learnerId, MemberName name, Role role, DateTimeOffset now, CancellationToken cancellationToken) =>
        InLockedTransactionAsync(
            by,
            learnerId,
            async cancellation =>
            {
                if (await database.LockLearnerAsync(learnerId, cancellation) is not { DeletedAt: null } learner
                    || await database.Users.AsNoTracking().SingleOrDefaultAsync(
                        user => user.LearnerId == learnerId, cancellation) is not { } account)
                {
                    return new RoleChange(RoleOutcome.NoAccount);
                }

                if (!account.TwoFactorEnabled
                    && !await database.UserPasskeys.AnyAsync(passkey => passkey.UserId == account.Id, cancellation))
                {
                    return new RoleChange(RoleOutcome.NoKey);
                }

                var member = await database.Members.SingleOrDefaultAsync(row => row.LearnerId == learnerId, cancellation);
                var before = member?.Role;
                if (by is null && before == role)
                {
                    return new RoleChange(RoleOutcome.Done);
                }

                if (before is null)
                {
                    // Ends every cookie. Otherwise a request that began without the role could still add a key, with Google alone.
                    learner.Stamp = Guid.NewGuid();
                }

                member ??= database.Add(new StoredMember
                {
                    LearnerId = learnerId,
                    Name = name.Value,
                    Role = null,
                    Since = now.ToUniversalTime(),
                    GivenBy = by,
                }).Entity;
                member.Name = name.Value;
                if (before != role)
                {
                    (member.Role, member.Since, member.GivenBy) = (role, now.ToUniversalTime(), by);
                    database.Add(StoredChange.OfRole(now, by, learnerId, before, role));
                    await database.EndKeysAsync(learnerId, now, cancellation);
                }

                await database.SaveChangesAsync(cancellation);
                return new RoleChange(
                    RoleOutcome.Done,
                    before == role ? null : await TellAsync(member, by, before, role, cancellation));
            },
            cancellationToken);

    public Task<RoleChange> TakeRoleAsync(
        Guid by, Guid learnerId, DateTimeOffset now, CancellationToken cancellationToken) =>
        InLockedTransactionAsync(
            by,
            learnerId,
            async cancellation => new RoleChange(
                RoleOutcome.Done,
                await database.TakeRoleAsync(learnerId, by, now, cancellation) is var (member, before)
                    ? await TellAsync(member, by, before, after: null, cancellation)
                    : null),
            cancellationToken);

    public Task<bool> SignOutAsync(Guid by, Guid learnerId, DateTimeOffset now, CancellationToken cancellationToken) =>
        database.InTransactionAsync(
            async cancellation =>
            {
                var stamp = Guid.NewGuid();
                var isThere = await database.Learners
                    .Where(row => row.Id == learnerId && database.Users.Any(user => user.LearnerId == row.Id))
                    .ExecuteUpdateAsync(set => set.SetProperty(row => row.Stamp, stamp), cancellation) > 0;
                if (isThere)
                {
                    database.Add(StoredChange.OfSignOut(now, by, learnerId));
                    await database.SaveChangesAsync(cancellation);
                }

                return isThere;
            },
            cancellationToken);

    /// <summary>One change at a time. Two admins who take each other's role would otherwise leave nobody.</summary>
    private Task<RoleChange> InLockedTransactionAsync(
        Guid? by, Guid learnerId, Func<CancellationToken, Task<RoleChange>> change, CancellationToken cancellationToken) =>
        database.InLockedTransactionAsync(
            MemberStore.RolesLock,
            async cancellation =>
                by == learnerId ? new RoleChange(RoleOutcome.IsYourself)
                : by is not null && !await database.Members.AnyAsync(
                    row => row.LearnerId == by && row.Role == Role.Admin, cancellation)
                    ? new RoleChange(RoleOutcome.NotAdmin)
                : await change(cancellation),
            cancellationToken);

    private async Task<RoleNews> TellAsync(
        StoredMember member, Guid? by, Role? before, Role? after, CancellationToken cancellationToken)
    {
        var admins = await database.Members.AsNoTracking()
            .Where(row => row.Role == Role.Admin && row.LearnerId != member.LearnerId)
            .ToListAsync(cancellationToken);
        var addresses = await ReadAddressesAsync(
            [member.LearnerId, .. admins.Select(admin => admin.LearnerId)], cancellationToken);
        return new RoleNews(
            NameOf(member),
            admins.Find(admin => admin.LearnerId == by)?.Name ?? "The command",
            before,
            after,
            [.. addresses[member.LearnerId]],
            [.. admins.SelectMany(admin => addresses[admin.LearnerId])]);
    }

    private async Task<ILookup<Guid, EmailAddress>> ReadAddressesAsync(
        IReadOnlyList<Guid> ids, CancellationToken cancellationToken)
    {
        var ways = await (from user in database.Users
                          where ids.Contains(user.LearnerId)
                          join login in database.UserLogins on user.Id equals login.UserId
                          orderby login.LoginProvider
                          select new
                          {
                              user.LearnerId,
                              Way = new WayToSignIn(
                                  login.LoginProvider,
                                  login.LoginProvider == WayToSignIn.Email ? login.ProviderKey : user.Email),
                          }).ToListAsync(cancellationToken);
        return ways.GroupBy(each => each.LearnerId, each => each.Way)
            .SelectMany(own => AccountStore.AddressesOf([.. own]).Select(address => (own.Key, Address: address)))
            .ToLookup(each => each.Key, each => each.Address);
    }

    private static MemberName NameOf(StoredMember row) => MemberName.TryRead(row.Name, out var name)
        ? name
        : throw new InvalidOperationException($"{row.LearnerId} has no name");
}
