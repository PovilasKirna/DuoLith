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

internal sealed class AccountStore(
    GandriusDbContext database, UserManager<Account> accounts, SecondStepCheck secondStep) : IAccountStore
{
    public Task<SignedIn?> SignInAsync(
        ProvenIdentity person, Guid? guest, DateTimeOffset now, CancellationToken cancellationToken) =>
        database.InLockedTransactionAsync<SignedIn?>(
            LockKeyOf(person),
            async cancellation =>
            {
                var isNew = false;
                if (await LockAccountAsync(person, cancellation) is not var (account, learner))
                {
                    isNew = true;
                    learner = await FindLearnerForNewAccountAsync(guest, now, cancellation);
                    account = await CreateAsync(person, learner);
                }
                else if (account.TwoFactorEnabled)
                {
                    return null;
                }

                return new SignedIn(await WelcomeAsync(person, account, learner, now, cancellation), isNew);
            },
            cancellationToken);

    public Task<SecondStep> FinishSignInAsync(
        ProvenIdentity person, string code, DateTimeOffset now, CancellationToken cancellationToken) =>
        database.InLockedTransactionAsync(
            LockKeyOf(person),
            async cancellation =>
            {
                if (await LockAccountAsync(person, cancellation) is not var (account, learner))
                {
                    return new SecondStep(SecondStepOutcome.Ended);
                }

                // The owner can have switched it off meanwhile, on another device.
                int? codesLeft = null;
                if (account.TwoFactorEnabled)
                {
                    (var outcome, codesLeft) = await secondStep.CheckAsync(account, code, now, cancellation);
                    if (outcome is not SecondStepOutcome.SignedIn)
                    {
                        return new SecondStep(outcome);
                    }
                }

                return new SecondStep(
                    SecondStepOutcome.SignedIn,
                    await WelcomeAsync(person, account, learner, now, cancellation),
                    codesLeft is { } left
                        ? new UsedRecoveryCode(left, await FindAddressesAsync(learner.Id, cancellation))
                        : null);
            },
            cancellationToken);

    public Task<AddedWay> AddWayAsync(
        RememberedLearner learner, ProvenIdentity person, CancellationToken cancellationToken) =>
        database.InLockedTransactionAsync(
            LockKeyOf(person),
            async cancellation =>
            {
                if (await database.LockLearnerAsync(learner.Id, cancellation) is not { } row
                    || row.Stamp != learner.Stamp
                    || await database.Users.SingleOrDefaultAsync(user => user.LearnerId == learner.Id, cancellation)
                        is not { } account)
                {
                    return new AddedWay(AddOutcome.SignedOut, []);
                }

                if (await accounts.FindByLoginAsync(person.Way, person.Id) is { } owner)
                {
                    return new AddedWay(owner.Id == account.Id ? AddOutcome.AlreadyThere : AddOutcome.Taken, []);
                }

                if (await database.UserLogins.AnyAsync(
                    login => login.UserId == account.Id && login.LoginProvider == person.Way, cancellation))
                {
                    return new AddedWay(AddOutcome.HasAnother, []);
                }

                await AddLoginAsync(account, person);
                await KeepAddressAsync(account, person);
                await database.SaveChangesAsync(cancellation);
                return new AddedWay(AddOutcome.Added, await FindAddressesAsync(learner.Id, cancellation));
            },
            cancellationToken);

    public Task<bool> ExistsAsync(ProvenIdentity person, CancellationToken cancellationToken) => database.UserLogins
        .AnyAsync(login => login.LoginProvider == person.Way && login.ProviderKey == person.Id, cancellationToken);

    public async Task<IReadOnlyList<WayToSignIn>> FindWaysToSignInAsync(Guid learnerId, CancellationToken cancellationToken) =>
        await (from account in database.Users
               where account.LearnerId == learnerId
               join login in database.UserLogins on account.Id equals login.UserId
               orderby login.LoginProvider
               select new WayToSignIn(
                   login.LoginProvider,
                   login.LoginProvider == WayToSignIn.Email ? login.ProviderKey : account.Email)).ToListAsync(cancellationToken);

    public Task<bool> IsOfferDueAsync(Guid learnerId, CancellationToken cancellationToken) => database.Users.AnyAsync(
        account => account.LearnerId == learnerId && account.OfferAnsweredAt == null
            && !database.UserPasskeys.Any(passkey => passkey.UserId == account.Id),
        cancellationToken);

    public Task AnswerOfferAsync(Guid learnerId, DateTimeOffset now, CancellationToken cancellationToken) =>
        database.InTransactionAsync(
            async cancellation =>
            {
                // A sign-in at the same time can write the whole account, and would undo the answer.
                await database.LockLearnerAsync(learnerId, cancellation);
                var at = now.ToUniversalTime();
                return await database.Users
                    .Where(account => account.LearnerId == learnerId && account.OfferAnsweredAt == null)
                    .ExecuteUpdateAsync(set => set.SetProperty(account => account.OfferAnsweredAt, at), cancellation);
            },
            cancellationToken);

    public Task<IReadOnlyList<EmailAddress>?> DeleteAsync(
        RememberedLearner learner, DateTimeOffset now, CancellationToken cancellationToken) =>
        database.InTransactionAsync<IReadOnlyList<EmailAddress>?>(
            async cancellation =>
            {
                var (at, stamp) = (now.ToUniversalTime(), Guid.NewGuid());
                var isDeleted = await database.Learners
                    .Where(row => row.Id == learner.Id && row.Stamp == learner.Stamp
                        && database.Users.Any(account => account.LearnerId == row.Id))
                    .ExecuteUpdateAsync(
                        set => set.SetProperty(row => row.DeletedAt, at).SetProperty(row => row.Stamp, stamp),
                        cancellation) > 0;
                return isDeleted ? await FindAddressesAsync(learner.Id, cancellation) : null;
            },
            cancellationToken);

    public async Task<IReadOnlyList<LearnerWithAccount>> FindByAddressAsync(
        string address, CancellationToken cancellationToken)
    {
        var normalized = accounts.NormalizeEmail(address);
        var way = EmailAddress.TryRead(address, out var read) ? read.Value : null;
        return await (from account in database.Users
                      where account.NormalizedEmail == normalized
                          || database.UserLogins.Any(login => login.UserId == account.Id
                              && login.LoginProvider == WayToSignIn.Email && login.ProviderKey == way)
                      join learner in database.Learners on account.LearnerId equals learner.Id
                      orderby learner.CreatedAt
                      select new LearnerWithAccount(
                          learner.Id, learner.CreatedAt, learner.LastSeenAt, learner.DeletedAt != null))
            .ToListAsync(cancellationToken);
    }

    public Task<EraseResult> EraseAsync(Guid learnerId, DateTimeOffset now, CancellationToken cancellationToken) =>
        database.InTransactionAsync(
            async cancellation =>
            {
                if (await database.LockLearnerAsync(learnerId, cancellation) is not { } learner)
                {
                    return new EraseResult(IsErased: false);
                }

                if (learner.JoinedId is { } account)
                {
                    return new EraseResult(IsErased: false, account);
                }

                if (learner.GuestKeyHash is { } hash)
                {
                    database.Add(new EndedGuestKey(hash, LearnerId: null, now.ToUniversalTime()));
                    await database.SaveChangesAsync(cancellation);
                }

                // Guests who joined them have the same history.
                var ids = await database.Learners.Where(row => row.JoinedId == learnerId)
                    .Select(row => row.Id).ToListAsync(cancellation);
                ids.Add(learnerId);

                await database.EndedGuestKeys.Where(key => key.LearnerId == learnerId)
                    .ExecuteUpdateAsync(set => set.SetProperty(key => key.LearnerId, (Guid?)null), cancellation);

                // Their logins and everything else that Identity has go with them.
                await database.Users.Where(user => user.LearnerId == learnerId).ExecuteDeleteAsync(cancellation);

                // The database refuses to remove the learner if a table is missing here.
                await database.Answers.Where(row => ids.Contains(row.LearnerId)).ExecuteDeleteAsync(cancellation);
                await database.PlacementAnswers.Where(row => ids.Contains(row.LearnerId)).ExecuteDeleteAsync(cancellation);
                await database.FinishedLessons.Where(row => ids.Contains(row.LearnerId)).ExecuteDeleteAsync(cancellation);
                await database.SettingsChanges.Where(row => ids.Contains(row.LearnerId)).ExecuteDeleteAsync(cancellation);
                await database.Imports.Where(row => ids.Contains(row.LearnerId)).ExecuteDeleteAsync(cancellation);
                await database.Memories.Where(row => ids.Contains(row.LearnerId)).ExecuteDeleteAsync(cancellation);
                await database.LessonsDone.Where(row => ids.Contains(row.LearnerId)).ExecuteDeleteAsync(cancellation);
                await database.DailyXp.Where(row => ids.Contains(row.LearnerId)).ExecuteDeleteAsync(cancellation);
                await database.Learners.Where(row => row.JoinedId == learnerId).ExecuteDeleteAsync(cancellation);
                await database.Learners.Where(row => row.Id == learnerId).ExecuteDeleteAsync(cancellation);
                return new EraseResult(IsErased: true);
            },
            cancellationToken);

    /// <summary>Where to write to them about the account: the address that gets the codes, and the one from Google.</summary>
    public static IReadOnlyList<EmailAddress> AddressesOf(IReadOnlyList<WayToSignIn> ways) =>
        [.. ways
            .Select(way => EmailAddress.TryRead(way.Address, out var address) ? address : null)
            .OfType<EmailAddress>()
            .DistinctBy(address => address.Value)];

    public static void Check(IdentityResult result)
    {
        if (!result.Succeeded)
        {
            throw new InvalidOperationException(string.Join(' ', result.Errors.Select(error => error.Code)));
        }
    }

    /// <returns>Null when nobody has signed in like this before, or the account was erased while this waited.</returns>
    private async Task<(Account Account, Learner Learner)?> LockAccountAsync(
        ProvenIdentity person, CancellationToken cancellationToken)
    {
        if (await accounts.FindByLoginAsync(person.Way, person.Id) is not { } account)
        {
            return null;
        }

        if (await database.LockLearnerAsync(account.LearnerId, cancellationToken) is not { } learner)
        {
            // Otherwise the erased login would be in the way of a new one.
            database.ChangeTracker.Clear();
            return null;
        }

        // Another request can have changed it while this one waited for the learner.
        await database.Entry(account).ReloadAsync(cancellationToken);
        return (account, learner);
    }

    private async Task<RememberedLearner> WelcomeAsync(
        ProvenIdentity person, Account account, Learner learner, DateTimeOffset now, CancellationToken cancellationToken)
    {
        learner.NoteVisit(now);
        learner.DeletedAt = null;
        await KeepAddressAsync(account, person);
        await database.SaveChangesAsync(cancellationToken);
        return new RememberedLearner(learner.Id, learner.Stamp);
    }

    private async Task<IReadOnlyList<EmailAddress>> FindAddressesAsync(Guid learnerId, CancellationToken cancellationToken) =>
        AddressesOf(await FindWaysToSignInAsync(learnerId, cancellationToken));

    private async Task<Learner> FindLearnerForNewAccountAsync(
        Guid? guest, DateTimeOffset now, CancellationToken cancellationToken)
    {
        if (guest is not { } id
            || await database.LockLearnerAsync(id, cancellationToken) is not { } learner
            || learner.GuestKeyHash is not { } hash)
        {
            // Without a key, it's someone with an account, or a guest who has joined one or was left out.
            return database.Add(Learner.New(guestKey: null, now)).Entity;
        }

        database.Add(new EndedGuestKey(hash, learner.Id, now.ToUniversalTime()));
        learner.GuestKeyHash = null;

        // Cookies from before are of a guest. From now on, a browser has to sign in.
        learner.Stamp = Guid.NewGuid();
        return learner;
    }

    private async Task<Account> CreateAsync(ProvenIdentity person, Learner learner)
    {
        var id = Guid.CreateVersion7();
        var account = new Account { Id = id, UserName = id.ToString(), LearnerId = learner.Id };
        Check(await accounts.CreateAsync(account));
        await AddLoginAsync(account, person);
        return account;
    }

    private async Task AddLoginAsync(Account account, ProvenIdentity person) => Check(
        await accounts.AddLoginAsync(account, new UserLoginInfo(person.Way, person.Id, providerDisplayName: null)));

    /// <summary>The one from Google, which can change.</summary>
    private async Task KeepAddressAsync(Account account, ProvenIdentity person)
    {
        if (person.VerifiedEmail is { } email && account.Email != email)
        {
            (account.Email, account.EmailConfirmed) = (email, true);
            Check(await accounts.UpdateAsync(account));
        }
    }

    /// <summary>Someone who signs in twice at once would otherwise get two accounts, or an error.</summary>
    private static long LockKeyOf(ProvenIdentity person) =>
        BinaryPrimitives.ReadInt64BigEndian(SHA256.HashData(Encoding.UTF8.GetBytes($"{person.Way} {person.Id}")));
}
