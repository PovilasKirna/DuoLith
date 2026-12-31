using System.Buffers.Binary;
using System.Security.Cryptography;
using System.Text;
using Gandrius.Application.Accounts;
using Gandrius.Application.Admin;
using Gandrius.Application.Progress;
using Gandrius.Infrastructure.Admin;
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
        InLockedTransactionAsync<SignedIn?>(
            person,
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

                var added = await WelcomeAsync(person, account, learner, now, cancellation);
                return new SignedIn(new RememberedLearner(learner.Id, learner.Stamp), isNew, added);
            },
            cancellationToken);

    public Task<SecondStep> FinishSignInAsync(
        ProvenIdentity person, string code, DateTimeOffset now, CancellationToken cancellationToken) =>
        InLockedTransactionAsync(
            person,
            async cancellation =>
            {
                if (await LockAccountAsync(person, cancellation) is not var (account, learner))
                {
                    return new SecondStep(SecondStepOutcome.Ended);
                }

                // The owner can have switched it off meanwhile, on another device.
                int? codesLeft = null;
                var isOn = account.TwoFactorEnabled;
                if (isOn)
                {
                    (var outcome, codesLeft) = await secondStep.CheckAsync(account, code, now, cancellation);
                    if (outcome is not SecondStepOutcome.SignedIn)
                    {
                        return new SecondStep(outcome);
                    }
                }

                var added = await WelcomeAsync(person, account, learner, now, cancellation);
                return new SecondStep(
                    SecondStepOutcome.SignedIn,
                    new RememberedLearner(learner.Id, learner.Stamp),
                    isOn,
                    codesLeft is { } left
                        ? new UsedRecoveryCode(left, await FindAddressesAsync(learner.Id, cancellation))
                        : null,
                    added);
            },
            cancellationToken);

    public Task<AddedWay> AddWayAsync(
        RememberedLearner learner, ProvenIdentity person, CancellationToken cancellationToken) =>
        InLockedTransactionAsync(
            person,
            async cancellation =>
            {
                if (await database.LockLearnerAsync(learner.Id, cancellation) is not { } row
                    || row.Stamp != learner.Stamp
                    || await database.Users.SingleOrDefaultAsync(user => user.LearnerId == learner.Id, cancellation)
                        is not { } account)
                {
                    return new AddedWay(AddOutcome.SignedOut, []);
                }

                if (await FindAccountAsync(person, cancellation) is { } owner && owner.Id != account.Id)
                {
                    return new AddedWay(AddOutcome.Taken, []);
                }

                if (await accounts.FindByLoginAsync(person.Way, person.Id) is not null)
                {
                    return new AddedWay(AddOutcome.AlreadyThere, []);
                }

                if (await HasWayAsync(account, person.Way, cancellation))
                {
                    return new AddedWay(AddOutcome.HasAnother, []);
                }

                await AddLoginAsync(account, person);
                await KeepAddressAsync(account, person);
                await database.SaveChangesAsync(cancellation);
                return new AddedWay(AddOutcome.Added, await FindAddressesAsync(learner.Id, cancellation));
            },
            cancellationToken);

    public async Task<bool> ExistsAsync(ProvenIdentity person, CancellationToken cancellationToken) =>
        await FindAccountAsync(person, cancellationToken) is not null;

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

    public Task<DeletedAccount> DeleteAsync(
        RememberedLearner learner, DateTimeOffset now, CancellationToken cancellationToken) =>
        database.InLockedTransactionAsync(
            MemberStore.RolesLock,
            async cancellation =>
            {
                if (await IsLastAdminAsync(learner.Id, cancellation))
                {
                    return new DeletedAccount(DeleteOutcome.IsLastAdmin);
                }

                var (at, stamp) = (now.ToUniversalTime(), Guid.NewGuid());
                var isDeleted = await database.Learners
                    .Where(row => row.Id == learner.Id && row.Stamp == learner.Stamp
                        && database.Users.Any(account => account.LearnerId == row.Id))
                    .ExecuteUpdateAsync(
                        set => set.SetProperty(row => row.DeletedAt, at).SetProperty(row => row.Stamp, stamp),
                        cancellation) > 0;
                if (!isDeleted)
                {
                    return new DeletedAccount(DeleteOutcome.SignedOut);
                }

                await TakeRoleAsync(learner.Id, by: learner.Id, at, cancellation);
                return new DeletedAccount(DeleteOutcome.Deleted, await FindAddressesAsync(learner.Id, cancellation));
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
        database.InLockedTransactionAsync(
            MemberStore.RolesLock,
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

                // A report stays, but not what they answered.
                await database.Reports
                    .Where(report => database.Answers.Any(
                        row => ids.Contains(row.LearnerId) && row.EventId == report.AnswerId))
                    .ExecuteUpdateAsync(set => set.SetProperty(report => report.AnswerId, (Guid?)null), cancellation);

                // The database refuses to remove the learner if a table is missing here.
                await database.Answers.Where(row => ids.Contains(row.LearnerId)).ExecuteDeleteAsync(cancellation);
                await database.PlacementAnswers.Where(row => ids.Contains(row.LearnerId)).ExecuteDeleteAsync(cancellation);
                await database.FinishedLessons.Where(row => ids.Contains(row.LearnerId)).ExecuteDeleteAsync(cancellation);
                await database.SettingsChanges.Where(row => ids.Contains(row.LearnerId)).ExecuteDeleteAsync(cancellation);
                await database.Imports.Where(row => ids.Contains(row.LearnerId)).ExecuteDeleteAsync(cancellation);
                await database.Memories.Where(row => ids.Contains(row.LearnerId)).ExecuteDeleteAsync(cancellation);
                await database.LessonsDone.Where(row => ids.Contains(row.LearnerId)).ExecuteDeleteAsync(cancellation);
                await database.StepParts.Where(row => ids.Contains(row.LearnerId)).ExecuteDeleteAsync(cancellation);
                await database.DailyXp.Where(row => ids.Contains(row.LearnerId)).ExecuteDeleteAsync(cancellation);
                await TakeRoleAsync(learnerId, by: null, now.ToUniversalTime(), cancellation);
                await database.Members.Where(row => row.LearnerId == learnerId).ExecuteDeleteAsync(cancellation);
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

    private async Task<bool> IsLastAdminAsync(Guid learnerId, CancellationToken cancellationToken)
    {
        var admins = await database.Members.Where(member => member.Role == Role.Admin)
            .Select(member => member.LearnerId).Take(2).ToListAsync(cancellationToken);
        return admins is [var only] && only == learnerId;
    }

    /// <summary>Signing in again brings the account back, but not the role.</summary>
    private async Task TakeRoleAsync(Guid learnerId, Guid? by, DateTimeOffset at, CancellationToken cancellationToken)
    {
        if (await database.Members.SingleOrDefaultAsync(row => row.LearnerId == learnerId, cancellationToken)
            is not { Role: { } role } member)
        {
            return;
        }

        (member.Role, member.Since, member.GivenBy) = (null, at, by);
        database.Add(StoredChange.OfRole(at, by, learnerId, role, after: null));
        await database.SaveChangesAsync(cancellationToken);
    }

    /// <summary>By this way to sign in, or else by the address that they have shown to be theirs.</summary>
    private async Task<Account?> FindAccountAsync(ProvenIdentity person, CancellationToken cancellationToken)
    {
        if (await accounts.FindByLoginAsync(person.Way, person.Id) is { } known)
        {
            return known;
        }

        if (MailboxOf(person) is not { } mailbox)
        {
            return null;
        }

        if (person.Way != WayToSignIn.Email)
        {
            // With another Google account it's someone who uses both, and the owner couldn't tell which one is which.
            return await accounts.FindByLoginAsync(WayToSignIn.Email, mailbox.Value) is { } account
                && !await HasWayAsync(account, person.Way, cancellationToken) ? account : null;
        }

        // A company can give an address to someone new. While two accounts have it, nobody can say whose it is.
        var normalized = accounts.NormalizeEmail(mailbox.Value);
        var found = await database.Users
            .Where(account => account.NormalizedEmail == normalized && account.EmailConfirmed)
            .Take(2).ToListAsync(cancellationToken);
        return found is [var only] ? only : null;
    }

    private Task<bool> HasWayAsync(Account account, string way, CancellationToken cancellationToken) =>
        database.UserLogins.AnyAsync(
            login => login.UserId == account.Id && login.LoginProvider == way, cancellationToken);

    /// <summary>The address that they have shown to be theirs.</summary>
    private static EmailAddress? MailboxOf(ProvenIdentity person)
    {
        var text = person.Way == WayToSignIn.Email ? person.Id : person.OwnsEmail ? person.VerifiedEmail : null;
        return EmailAddress.TryRead(text, out var address) ? address : null;
    }

    /// <returns>Null when they have no account, or it stopped being theirs while this waited.</returns>
    private async Task<(Account Account, Learner Learner)?> LockAccountAsync(
        ProvenIdentity person, CancellationToken cancellationToken)
    {
        if (await FindAccountAsync(person, cancellationToken) is not { } account)
        {
            return null;
        }

        // Another request can have changed or erased it while this one waited for the learner. It can also have another
        // address now, or another Google account, and then this person no longer finds it.
        if (await database.LockLearnerAsync(account.LearnerId, cancellationToken) is { } learner)
        {
            await database.Entry(account).ReloadAsync(cancellationToken);
            if ((await FindAccountAsync(person, cancellationToken))?.Id == account.Id)
            {
                return (account, learner);
            }
        }

        // Otherwise an erased login would be in the way of a new one.
        database.ChangeTracker.Clear();
        return null;
    }

    /// <returns>Where to write to the owner, when their account now has Google too.</returns>
    private async Task<IReadOnlyList<EmailAddress>?> WelcomeAsync(
        ProvenIdentity person, Account account, Learner learner, DateTimeOffset now, CancellationToken cancellationToken)
    {
        learner.NoteVisit(now);
        learner.DeletedAt = null;

        // An account that their address has found. If it has another one for codes, it keeps that one.
        var isAdded = !await HasWayAsync(account, person.Way, cancellationToken);
        if (isAdded)
        {
            await AddLoginAsync(account, person);
        }

        await KeepAddressAsync(account, person);
        await database.SaveChangesAsync(cancellationToken);

        // A code to Google's address could open the account before, so that's no news to the owner.
        return isAdded && person.Way != WayToSignIn.Email
            ? await FindAddressesAsync(learner.Id, cancellationToken)
            : null;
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

    /// <summary>
    /// The one from Google, which can change. If Google no longer names one, we still write to the last one, but it doesn't
    /// find the account any more.
    /// </summary>
    private async Task KeepAddressAsync(Account account, ProvenIdentity person)
    {
        var email = person.VerifiedEmail ?? account.Email;
        if (person.Way != WayToSignIn.Email && (account.Email, account.EmailConfirmed) != (email, person.OwnsEmail))
        {
            (account.Email, account.EmailConfirmed) = (email, person.OwnsEmail);
            Check(await accounts.UpdateAsync(account));
        }
    }

    /// <summary>
    /// Someone who signs in twice at once would otherwise get two accounts, or an error. With Google and a code at once too,
    /// so both wait for the address.
    /// </summary>
    private Task<T> InLockedTransactionAsync<T>(
        ProvenIdentity person, Func<CancellationToken, Task<T>> work, CancellationToken cancellationToken) =>
        database.InLockedTransactionAsync(
            LockKeyOf(person.Way, person.Id),
            cancellation => person.Way != WayToSignIn.Email && MailboxOf(person) is { } mailbox
                ? database.InLockedTransactionAsync(LockKeyOf(WayToSignIn.Email, mailbox.Value), work, cancellation)
                : work(cancellation),
            cancellationToken);

    private static long LockKeyOf(string way, string id) =>
        BinaryPrimitives.ReadInt64BigEndian(SHA256.HashData(Encoding.UTF8.GetBytes($"{way} {id}")));
}
