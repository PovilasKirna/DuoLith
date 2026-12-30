using System.Buffers.Binary;
using System.Security.Cryptography;
using System.Text;
using Gandrius.Application.Accounts;
using Gandrius.Application.Progress;
using Gandrius.Infrastructure.Database;
using Gandrius.Infrastructure.Progress;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Gandrius.Infrastructure.Accounts;

internal sealed class AccountStore(GandriusDbContext database, UserManager<Account> accounts) : IAccountStore
{
    public Task<RememberedLearner> SignInAsync(
        ProvenIdentity person, Guid? guest, DateTimeOffset now, CancellationToken cancellationToken) =>
        database.InLockedTransactionAsync(
            LockKeyOf(person),
            async cancellation =>
            {
                var account = await accounts.FindByLoginAsync(person.Way, person.Id);
                var learner = account is null
                    ? await FindLearnerForNewAccountAsync(guest, now, cancellation)
                    : await database.LockLearnerAsync(account.LearnerId, cancellation)
                        ?? throw new InvalidOperationException("The account has no learner");
                learner.NoteVisit(now);
                learner.DeletedAt = null;
                account ??= await CreateAsync(person, learner);

                if (person.VerifiedEmail is { } email && account.Email != email)
                {
                    (account.Email, account.EmailConfirmed) = (email, true);
                    Check(await accounts.UpdateAsync(account));
                }

                await database.SaveChangesAsync(cancellation);
                return new RememberedLearner(learner.Id, learner.Stamp);
            },
            cancellationToken);

    private async Task<Learner> FindLearnerForNewAccountAsync(
        Guid? guest, DateTimeOffset now, CancellationToken cancellationToken)
    {
        if (guest is not { } id
            || await database.LockLearnerAsync(id, cancellationToken) is not { } learner
            || await database.Users.AnyAsync(account => account.LearnerId == id, cancellationToken))
        {
            return database.Add(Learner.New(guestKey: null, now)).Entity;
        }

        if (learner.GuestKeyHash is { } hash)
        {
            database.Add(new EndedGuestKey(hash, learner.Id, now.ToUniversalTime()));
            learner.GuestKeyHash = null;
        }

        // Cookies from before are of a guest. From now on, a browser has to sign in.
        learner.Stamp = Guid.NewGuid();
        return learner;
    }

    private async Task<Account> CreateAsync(ProvenIdentity person, Learner learner)
    {
        var id = Guid.CreateVersion7();
        var account = new Account { Id = id, UserName = id.ToString(), LearnerId = learner.Id };
        Check(await accounts.CreateAsync(account));
        Check(await accounts.AddLoginAsync(account, new UserLoginInfo(person.Way, person.Id, providerDisplayName: null)));
        return account;
    }

    /// <summary>Someone who signs in twice at once would otherwise get two accounts, or an error.</summary>
    private static long LockKeyOf(ProvenIdentity person) =>
        BinaryPrimitives.ReadInt64BigEndian(SHA256.HashData(Encoding.UTF8.GetBytes($"{person.Way} {person.Id}")));

    private static void Check(IdentityResult result)
    {
        if (!result.Succeeded)
        {
            throw new InvalidOperationException(string.Join(' ', result.Errors.Select(error => error.Code)));
        }
    }
}
