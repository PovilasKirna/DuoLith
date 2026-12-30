using Gandrius.Application.Accounts;
using Gandrius.Application.Progress;
using Gandrius.Domain.Progress;
using Gandrius.Infrastructure.Tests.Progress;
using Gandrius.Tests.Support;
using Npgsql;

namespace Gandrius.Infrastructure.Tests.Accounts;

public sealed class AccountTests : ProgressTest
{
    private static readonly ProvenIdentity Ona = new("google", "1001", "ona@example.com");
    private static readonly ProvenIdentity Jonas = new("google", "1002", "jonas@example.com");

    [PostgresFact]
    public async Task ANewAccountGetsTheGuestWithAllTheirProgress()
    {
        var key = NewKey();
        var guest = await RememberAsync(key);
        var saved = await SaveAsync(guest.Id, Answered("w-kava"), Finished("maistas-1"));

        var signedIn = await SignInAsync(Ona, guest.Id);

        Assert.Equal(guest.Id, signedIn.Id);
        AssertSame(saved.Progress, (await ReadAsync(signedIn.Id))!.Progress);
    }

    [PostgresFact]
    public async Task TheGuestsKeyAndCookiesEndWithANewAccount()
    {
        var key = NewKey();
        var guest = await RememberAsync(key);

        var signedIn = await SignInAsync(Ona, guest.Id);

        Assert.False(await IsStillValidAsync(guest));
        Assert.True(await IsStillValidAsync(signedIn));
        Assert.Null(await RunAsync<ILearnerStore, RememberedLearner?>(learners => learners.FindAsync(key, default)));
        Assert.Null(await RunAsync<CreateGuest, RememberedLearner?>(create => create.ExecuteAsync(key, default)));
    }

    [PostgresFact]
    public async Task ARequestDuringTheSignInMakesNobody()
    {
        var key = NewKey();
        var guest = await FindLearnerAsync(key);
        await using var source = NpgsqlDataSource.Create(Database.ConnectionString);
        await using var signIn = await source.OpenConnectionAsync();
        await using var transaction = await signIn.BeginTransactionAsync();
        await using var end = new NpgsqlCommand(
            $"""
            INSERT INTO accounts.ended_guest_keys VALUES ('\x{Convert.ToHexStringLower(key.Hash)}', '{guest}', now());
            UPDATE progress.learners SET guest_key_hash = null WHERE id = '{guest}';
            """,
            signIn);
        await end.ExecuteNonQueryAsync();

        // It can't see yet that the key has ended, so it tries to add someone, and waits because the key is taken.
        var late = RunAsync<ILearnerStore, RememberedLearner?>(learners => learners.CreateAsync(key, Now, default));
        await Task.Delay(500);
        Assert.False(late.IsCompleted);
        await transaction.CommitAsync();

        Assert.Null(await late);
        Assert.Equal(1, await Database.QueryAsync<long>("SELECT count(*) FROM progress.learners"));
    }

    [PostgresFact]
    public async Task ARequestFromBeforeTheSignInSavesNothing()
    {
        // The API has already found out who sent it.
        var guest = await RememberAsync(NewKey());
        var signedIn = await SignInAsync(Ona, guest.Id);

        Assert.Null(await SendAsync(guest, Answered("w-kava")));
        Assert.Null(await RunAsync<ILearnerStore, ImportResult?>(learners =>
            learners.ImportAsync(guest, Check(LearnerProgress.Blank, Guid.NewGuid()), Now, default)));

        Assert.Equal(0, (await ReadAsync(signedIn.Id))!.Revision);
        Assert.Equal(1, (await SendAsync(signedIn, Answered("w-kava")))!.Revision);
    }

    [PostgresFact]
    public async Task SomeoneWithAnAccountGetsItOnEveryDevice()
    {
        var laptop = await SignInAsync(Ona, await FindLearnerAsync());
        var (guestKey, phone) = (NewKey(), await SignInAsync(Ona, guest: null));
        var guest = await RememberAsync(guestKey);

        Assert.Equal(laptop, phone);
        Assert.Equal(laptop, await SignInAsync(Ona, guest.Id));

        // The guest stays as they were, until the learner says what to do with that progress.
        Assert.Equal(guest, await RememberAsync(guestKey));
        Assert.True(await IsStillValidAsync(guest));
    }

    [PostgresFact]
    public async Task NobodyGetsTheLearnerOfSomeoneElse()
    {
        var ona = await SignInAsync(Ona, await FindLearnerAsync());

        // The browser still has Ona's cookie.
        var jonas = await SignInAsync(Jonas, ona.Id);

        Assert.NotEqual(ona.Id, jonas.Id);
        Assert.True(await IsStillValidAsync(ona));
        Assert.NotEqual(ona.Id, (await SignInAsync(new("email", Ona.Id, Ona.VerifiedEmail), guest: null)).Id);
    }

    [PostgresFact]
    public async Task SomeoneNewWithoutAGuestStartsEmpty()
    {
        var signedIn = await SignInAsync(Ona, guest: null);

        Assert.Equal(0, (await ReadAsync(signedIn.Id))!.Revision);
        Assert.NotEqual(signedIn.Id, (await SignInAsync(Jonas, guest: Guid.NewGuid())).Id);
    }

    [PostgresFact]
    public async Task SigningInTwiceAtOnceMakesOneAccount()
    {
        var guest = await FindLearnerAsync();

        var signedIn = await Task.WhenAll(Enumerable.Range(0, 6).Select(_ => SignInAsync(Ona, guest)));

        Assert.Equal(guest, Assert.Single(signedIn.Distinct()).Id);
        Assert.Equal(1, await Database.QueryAsync<long>("SELECT count(*) FROM accounts.users"));
        Assert.Single((await Task.WhenAll(SignInAsync(Jonas, null), SignInAsync(Jonas, null))).Distinct());
    }

    [PostgresFact]
    public async Task OnlySigningInBringsADeletedAccountBack()
    {
        var signedIn = await SignInAsync(Ona, await FindLearnerAsync());
        await Database.ExecuteAsync("UPDATE progress.learners SET deleted_at = now(), last_seen_at = '2026-01-01'");

        // Requests that were on their way during the deletion.
        await RunAsync<ILearnerStore>(learners => learners.NoteVisitAsync(signedIn.Id, Now, default));
        await SaveAsync(signedIn.Id, Answered("w-kava"));
        Assert.True(await IsDeletedAsync(signedIn.Id));

        Assert.Equal(signedIn, await SignInAsync(Ona, guest: null));
        Assert.False(await IsDeletedAsync(signedIn.Id));
    }

    [PostgresFact]
    public async Task ALateRequestDoesNotDeleteAnAccountThatIsBack()
    {
        var before = await SignInAsync(Ona, guest: null);
        Assert.True(await DeleteAsync(before));
        var back = await SignInAsync(Ona, guest: null);

        Assert.False(await DeleteAsync(before));

        Assert.False(await IsDeletedAsync(back.Id));
        Assert.True(await IsStillValidAsync(back));
    }

    [PostgresFact]
    public async Task StayingAwayForYearsDeletesNoAccount()
    {
        var signedIn = await SignInAsync(Ona, await FindLearnerAsync());
        var guest = await FindLearnerAsync();
        await Database.ExecuteAsync("UPDATE progress.learners SET last_seen_at = '2020-01-01'");

        await RunAsync<CreateGuest>(create => create.ExecuteAsync(NewKey(), default));

        Assert.False(await IsDeletedAsync(signedIn.Id));
        Assert.True(await IsDeletedAsync(guest));
    }

    [PostgresFact]
    public async Task TheAddressFollowsTheOneThatGoogleHasVerified()
    {
        await SignInAsync(Ona, guest: null);
        await SignInAsync(Ona with { VerifiedEmail = null }, guest: null);
        Assert.Equal("ona@example.com", await ReadEmailAsync());

        await SignInAsync(Ona with { VerifiedEmail = "ona.new@example.com" }, guest: null);
        Assert.Equal("ona.new@example.com", await ReadEmailAsync());
    }

    [PostgresFact]
    public async Task ErasingLeavesNothingButTheEndedKeyAndTouchesNobodyElse()
    {
        var (key, guestKey) = (NewKey(), NewKey());
        var ona = await SignInAsync(Ona, await FindLearnerAsync(key));
        var (guest, jonas) = (await FindLearnerAsync(guestKey), await SignInAsync(Jonas, guest: null));
        await FillAsync(ona.Id);
        await FillAsync(guest);
        await FillAsync(jonas.Id);

        Assert.True(await EraseAsync(ona.Id));
        Assert.True(await EraseAsync(guest));
        Assert.False(await EraseAsync(guest));

        foreach (var table in await ReadTablesAsync())
        {
            Assert.Equal(jonas.Id, await Database.QueryAsync<Guid>($"SELECT learner_id FROM progress.{table}"));
        }

        Assert.Equal(1, await Database.QueryAsync<long>("SELECT count(*) FROM progress.learners"));
        Assert.Equal("1002", await Database.QueryAsync<string>("SELECT string_agg(provider_key, ' ') FROM accounts.logins"));
        Assert.Equal(2, await Database.QueryAsync<long>("SELECT count(*) FROM accounts.ended_guest_keys WHERE learner_id IS NULL"));
        foreach (var ended in new[] { key, guestKey })
        {
            Assert.Null(await RunAsync<CreateGuest, RememberedLearner?>(create => create.ExecuteAsync(ended, default)));
        }

        // They can always start again.
        Assert.NotEqual(ona.Id, (await SignInAsync(Ona, guest: null)).Id);
    }

    [PostgresFact]
    public async Task AnAddressCanHaveHadSeveralPeople()
    {
        var before = await SignInAsync(Ona, guest: null);
        await Database.ExecuteAsync("UPDATE progress.learners SET deleted_at = now()");
        var after = await SignInAsync(Jonas with { VerifiedEmail = Ona.VerifiedEmail }, guest: null);

        var found = await RunAsync<IAccountStore, IReadOnlyList<LearnerWithAccount>>(
            accounts => accounts.FindByAddressAsync("Ona@Example.com", default));

        Assert.Equal(
            new[] { (before.Id, true), (after.Id, false) }.Order(), found.Select(each => (each.Id, each.IsDeleted)).Order());
    }

    private Task<bool> EraseAsync(Guid learner) =>
        RunAsync<IAccountStore, bool>(accounts => accounts.EraseAsync(learner, Now, default));

    private Task<bool> DeleteAsync(RememberedLearner learner) =>
        RunAsync<IAccountStore, bool>(accounts => accounts.DeleteAsync(learner, Now, default));

    private Task<bool> IsDeletedAsync(Guid learner) =>
        Database.QueryAsync<bool>($"SELECT deleted_at IS NOT NULL FROM progress.learners WHERE id = '{learner}'");

    private Task<string> ReadEmailAsync() => Database.QueryAsync<string>("SELECT email FROM accounts.users");

    private Task<RememberedLearner> SignInAsync(ProvenIdentity person, Guid? guest) =>
        RunAsync<IAccountStore, RememberedLearner>(accounts => accounts.SignInAsync(person, guest, Now, default));

    private async Task<RememberedLearner> RememberAsync(GuestKey key)
    {
        await FindLearnerAsync(key);
        return (await RunAsync<ILearnerStore, RememberedLearner?>(learners => learners.FindAsync(key, default)))!;
    }

    private Task<bool> IsStillValidAsync(RememberedLearner learner) =>
        RunAsync<ILearnerStore, bool>(learners => learners.IsStillValidAsync(learner, default));
}
