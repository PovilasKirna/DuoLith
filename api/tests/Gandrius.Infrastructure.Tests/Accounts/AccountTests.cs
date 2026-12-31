using Gandrius.Application.Accounts;
using Gandrius.Application.Progress;
using Gandrius.Domain.Progress;
using Gandrius.Infrastructure.Tests.Progress;
using Gandrius.Tests.Support;
using Npgsql;

namespace Gandrius.Infrastructure.Tests.Accounts;

public sealed class AccountTests : AccountTest
{
    private static readonly ProvenIdentity OnasEmail = new(WayToSignIn.Email, "ona@example.org", VerifiedEmail: null);

    /// <summary>Google is sure that the address is hers, and a code went to the same one.</summary>
    private static readonly ProvenIdentity SureOna = Ona with { VerifiedEmail = "Ona@Example.org", OwnsEmail = true };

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
    public async Task ASecondWayLeadsToTheSameLearner()
    {
        var ona = await SignInAsync(Ona, await FindLearnerAsync());

        Assert.Equal("Added ona@example.org ona@example.com", await AddAsync(ona, OnasEmail));
        Assert.Equal("AlreadyThere", await AddAsync(ona, OnasEmail));
        Assert.Equal("HasAnother", await AddAsync(ona, OnasEmail with { Id = "ona@example.net" }));

        // The cookie still counts, and either way brings the same one.
        Assert.True(await IsStillValidAsync(ona));
        Assert.Equal(ona, await SignInAsync(OnasEmail, guest: null));
        Assert.Equal(ona, await SignInAsync(Ona, guest: null));
    }

    [PostgresFact]
    public async Task TheAddressFromGoogleIsKeptWhenGoogleIsTheSecondWay()
    {
        var ona = await SignInAsync(OnasEmail, guest: null);

        Assert.Equal("Added ona@example.org ona@example.com", await AddAsync(ona, Ona));
        Assert.Equal("ona@example.com", await ReadEmailAsync());
    }

    [PostgresFact]
    public async Task AWayThatBelongsToAnotherAccountStaysThere()
    {
        var ona = await SignInAsync(Ona, guest: null);
        var other = await SignInAsync(OnasEmail, guest: null);

        Assert.Equal("Taken", await AddAsync(ona, OnasEmail));

        // Signing in brings that one back.
        await DeleteAsync(other);
        Assert.Equal("Taken", await AddAsync(ona, OnasEmail));
        Assert.Equal(other.Id, (await SignInAsync(OnasEmail, guest: null)).Id);
    }

    [PostgresTheory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task GoogleAndACodeForTheSameAddressLeadToOneAccount(bool isGoogleFirst)
    {
        var (first, second) = isGoogleFirst ? (SureOna, OnasEmail) : (OnasEmail, SureOna);
        Assert.False(await ExistsAsync(second));
        var ona = await SignInAsync(first, await FindLearnerAsync());

        Assert.True(await ExistsAsync(second));
        Assert.Equal(ona, await SignInAsync(second, guest: null));
        Assert.Equal(["email ona@example.org", "google Ona@Example.org"], await FindWaysAsync(ona.Id));

        // Also when it was marked as deleted.
        await DeleteAsync(ona);
        Assert.Equal(ona.Id, (await SignInAsync(second, guest: null)).Id);
        Assert.False(await IsDeletedAsync(ona.Id));
        Assert.Equal(1, await Database.QueryAsync<long>("SELECT count(*) FROM accounts.users"));
    }

    [PostgresFact]
    public async Task GoogleAndACodeAtOnceMakeOneAccount()
    {
        var signedIn = await Task.WhenAll(
            Enumerable.Range(0, 6).Select(each => SignInAsync(each % 2 == 0 ? SureOna : OnasEmail, guest: null)));

        Assert.Single(signedIn.Distinct());
        Assert.Equal(1, await Database.QueryAsync<long>("SELECT count(*) FROM accounts.users"));
    }

    [PostgresFact]
    public async Task AnAddressThatGoogleIsNotSureOfFindsNobody()
    {
        var unsure = SureOna with { OwnsEmail = false };
        var google = await SignInAsync(unsure, guest: null);
        Assert.False(await ExistsAsync(OnasEmail));

        var code = await SignInAsync(OnasEmail, guest: null);
        Assert.NotEqual(google.Id, code.Id);
        Assert.False(await ExistsAsync(unsure with { Id = "1003" }));

        // Two accounts stay two, also once Google is sure.
        Assert.Equal(google.Id, (await SignInAsync(SureOna, guest: null)).Id);
        Assert.Equal(code.Id, (await SignInAsync(OnasEmail, guest: null)).Id);
    }

    [PostgresFact]
    public async Task AnAddressThatTwoAccountsHaveFindsNeither()
    {
        // A company gave it to someone new.
        await SignInAsync(SureOna, guest: null);
        await SignInAsync(SureOna with { Id = Jonas.Id }, guest: null);

        Assert.False(await ExistsAsync(OnasEmail));
    }

    [PostgresFact]
    public async Task ACodeToGooglesAddressLeavesTheOneThatWasAdded()
    {
        var ona = await SignInAsync(SureOna, guest: null);
        await AddAsync(ona, OnasEmail with { Id = "ona@example.com" });

        Assert.Equal(ona, await SignInAsync(OnasEmail, guest: null));
        Assert.Equal(["email ona@example.com", "google Ona@Example.org"], await FindWaysAsync(ona.Id));
    }

    [PostgresFact]
    public async Task AnAccountWithGoogleDoesNotGetAnotherOne()
    {
        var ona = await SignInAsync(OnasEmail, guest: null);
        Assert.Equal("Added ona@example.org jonas@example.com", await AddAsync(ona, Jonas));

        Assert.NotEqual(ona.Id, (await SignInAsync(SureOna, guest: null)).Id);
    }

    [PostgresFact]
    public async Task AnAddressThatFindsAnotherAccountIsNotAdded()
    {
        var ona = await SignInAsync(SureOna, guest: null);
        var jonas = await SignInAsync(Jonas, guest: null);

        Assert.Equal("Taken", await AddAsync(jonas, OnasEmail));
        Assert.Equal("Added ona@example.org", await AddAsync(ona, OnasEmail));
    }

    [PostgresFact]
    public async Task AGuestOrSomeoneWhoWasSignedOutMeanwhileGetsNoOtherWay()
    {
        var guest = await RememberAsync(NewKey());
        Assert.Equal("SignedOut", await AddAsync(guest, Ona));

        var ona = await SignInAsync(Ona, guest.Id);
        await DeleteAsync(ona);
        Assert.Equal("SignedOut", await AddAsync(ona, OnasEmail));
        Assert.Equal(1, await Database.QueryAsync<long>("SELECT count(*) FROM accounts.logins"));
    }

    [PostgresFact]
    public async Task AddingAndSigningInAtOnceGivesTheWayToOneAccount()
    {
        var ona = await SignInAsync(Ona, guest: null);

        var adding = AddAsync(ona, OnasEmail);
        var signingIn = SignInAsync(OnasEmail, guest: null);

        Assert.Equal((await adding).StartsWith("Added", StringComparison.Ordinal), (await signingIn).Id == ona.Id);
    }

    [PostgresFact]
    public async Task ANewAddressFromGoogleIsKeptWhenTheAccountChangesDuringTheSignIn()
    {
        var ona = await SignInAsync(Ona, guest: null);
        await using var source = NpgsqlDataSource.Create(Database.ConnectionString);
        await using var adding = await source.OpenConnectionAsync();
        await using var transaction = await adding.BeginTransactionAsync();
        await using var add = new NpgsqlCommand(
            $"""
            SELECT 1 FROM progress.learners WHERE id = '{ona.Id}' FOR UPDATE;
            UPDATE accounts.users SET concurrency_stamp = 'changed';
            """,
            adding);
        await add.ExecuteNonQueryAsync();

        // It has found the account already, and waits for the learner.
        var signingIn = SignInAsync(Ona with { VerifiedEmail = "ona@example.net" }, guest: null);
        await Task.Delay(500);
        Assert.False(signingIn.IsCompleted);
        await transaction.CommitAsync();

        Assert.Equal(ona, await signingIn);
        Assert.Equal("ona@example.net", await ReadEmailAsync());
    }

    [PostgresTheory]
    [InlineData(true, "UPDATE accounts.users SET email_confirmed = false")]
    [InlineData(true, "UPDATE accounts.users SET email = 'x@example.org', normalized_email = 'X@EXAMPLE.ORG'")]
    [InlineData(false, "INSERT INTO accounts.logins (login_provider, provider_key, user_id) SELECT 'google', '9', id FROM accounts.users")]
    public async Task AnAddressThatStopsFindingTheAccountDuringTheSignInOpensAnother(bool isGoogleFirst, string change)
    {
        var (first, second) = isGoogleFirst ? (SureOna, OnasEmail) : (OnasEmail, SureOna);
        var ona = await SignInAsync(first, guest: null);
        await using var source = NpgsqlDataSource.Create(Database.ConnectionString);
        await using var changing = await source.OpenConnectionAsync();
        await using var transaction = await changing.BeginTransactionAsync();
        await using var command = new NpgsqlCommand($"SELECT 1 FROM progress.learners FOR UPDATE; {change};", changing);
        await command.ExecuteNonQueryAsync();

        // It has found the account already, and waits for the learner.
        var signingIn = SignInAsync(second, guest: null);
        await Task.Delay(500);
        Assert.False(signingIn.IsCompleted);
        await transaction.CommitAsync();

        Assert.NotEqual(ona.Id, (await signingIn).Id);
        Assert.Equal(ona.Id, (await SignInAsync(first, guest: null)).Id);
    }

    [PostgresFact]
    public async Task AnAccountThatIsErasedDuringTheSignInIsGone()
    {
        await SignInAsync(Ona, guest: null);
        var jonas = await SignInAsync(Jonas, guest: null);
        await using var source = NpgsqlDataSource.Create(Database.ConnectionString);
        await using var erasing = await source.OpenConnectionAsync();
        await using var transaction = await erasing.BeginTransactionAsync();
        await using var erase = new NpgsqlCommand(
            """
            SELECT 1 FROM progress.learners FOR UPDATE;
            DELETE FROM accounts.users;
            DELETE FROM progress.learners;
            """,
            erasing);
        await erase.ExecuteNonQueryAsync();

        // They have found the accounts already, and wait for the learners.
        var signingIn = SignInAsync(Jonas, guest: null);
        var finishing = RunAsync<IAccountStore, SecondStep>(accounts => accounts.FinishSignInAsync(Ona, "012345", Now, default));
        await Task.Delay(500);
        Assert.False(finishing.IsCompleted);
        Assert.False(signingIn.IsCompleted);
        await transaction.CommitAsync();

        Assert.Equal(new SecondStep(SecondStepOutcome.Ended), await finishing);
        Assert.NotEqual(jonas.Id, (await signingIn).Id);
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
        Assert.NotNull(await DeleteAsync(before));
        var back = await SignInAsync(Ona, guest: null);

        Assert.Null(await DeleteAsync(before));

        Assert.False(await IsDeletedAsync(back.Id));
        Assert.True(await IsStillValidAsync(back));
    }

    [PostgresFact]
    public async Task DeletingFindsEveryAddressOfTheAccountAndNoOther()
    {
        var ona = await SignInAsync(Ona, guest: null);
        await SignInAsync(Jonas, guest: null);

        // Also when the answer of the database gets lost. The cookie has ended by then.
        Watch.LoseNextCommit = true;
        Assert.Equal("ona@example.com", await DeleteAsync(ona));
        Assert.False(Watch.LoseNextCommit);
        Assert.True(await IsDeletedAsync(ona.Id));

        var back = await SignInAsync(Ona, guest: null);
        await Database.ExecuteAsync(
            "INSERT INTO accounts.logins (login_provider, provider_key, user_id) "
            + $"SELECT 'email', 'other@example.com', id FROM accounts.users WHERE learner_id = '{back.Id}'");
        Assert.Equal("other@example.com ona@example.com", await DeleteAsync(back));
    }

    [PostgresFact]
    public async Task AGuestHasNoAccountToDelete()
    {
        var guest = await FindLearnerAsync();
        var stamp = await Database.QueryAsync<Guid>($"SELECT stamp FROM progress.learners WHERE id = '{guest}'");
        Assert.Null(await DeleteAsync(new RememberedLearner(guest, stamp)));
        Assert.False(await IsDeletedAsync(guest));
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
    public async Task AnAddressThatGoogleNoLongerNamesFindsNobodyButIsKept()
    {
        await SignInAsync(SureOna, guest: null);
        Assert.True(await ExistsAsync(OnasEmail));

        await SignInAsync(SureOna with { VerifiedEmail = null, OwnsEmail = false }, guest: null);
        Assert.False(await ExistsAsync(OnasEmail));
        Assert.Equal(SureOna.VerifiedEmail, await ReadEmailAsync());
    }

    [PostgresFact]
    public async Task AnAddressThatGotACodeStaysAWayInWhateverGoogleSaysLater()
    {
        var ona = await SignInAsync(SureOna, guest: null);
        await SignInAsync(OnasEmail, guest: null);

        await SignInAsync(SureOna with { VerifiedEmail = null, OwnsEmail = false }, guest: null);
        Assert.Equal(ona, await SignInAsync(OnasEmail, guest: null));
    }

    [PostgresFact]
    public async Task ErasingLeavesNothingButTheEndedKeyAndTouchesNobodyElse()
    {
        var (key, guestKey) = (NewKey(), NewKey());
        var ona = await SignInAsync(Ona, await FindLearnerAsync(key));
        var (guest, jonas) = (await FindLearnerAsync(guestKey), await SignInAsync(Jonas, guest: null));
        await FillAsync(ona.Id);
        await FillAsync(guest);

        // Her phone, which has joined the account.
        var phoneKey = NewKey();
        var phone = await FindLearnerAsync(phoneKey);
        await FillAsync(phone);
        Assert.Equal(GuestOutcome.Joined, await JoinAsync(ona, phoneKey, add: true));
        await FillAsync(jonas.Id);

        // The account would still have what she did there.
        Assert.Equal(new EraseResult(IsErased: false, ona.Id), await EraseAsync(phone));
        Assert.True((await ReadAsync(phone))!.Revision > 0);

        Assert.True((await EraseAsync(ona.Id)).IsErased);
        Assert.True((await EraseAsync(guest)).IsErased);
        Assert.Equal(new EraseResult(IsErased: false), await EraseAsync(guest));

        foreach (var table in await ReadTablesAsync())
        {
            Assert.Equal(jonas.Id, await Database.QueryAsync<Guid>($"SELECT learner_id FROM progress.{table}"));
        }

        Assert.Equal(1, await Database.QueryAsync<long>("SELECT count(*) FROM progress.learners"));
        Assert.Equal("1002", await Database.QueryAsync<string>("SELECT string_agg(provider_key, ' ') FROM accounts.logins"));
        Assert.Equal(3, await Database.QueryAsync<long>("SELECT count(*) FROM accounts.ended_guest_keys WHERE learner_id IS NULL"));
        foreach (var ended in new[] { key, guestKey, phoneKey })
        {
            Assert.Null(await RunAsync<CreateGuest, RememberedLearner?>(create => create.ExecuteAsync(ended, default)));
        }

        // They can always start again.
        Assert.NotEqual(ona.Id, (await SignInAsync(Ona, guest: null)).Id);
    }

    [PostgresFact]
    public async Task TheVersionFromBeforeKnownWordsCanEraseSomeoneToo()
    {
        var ona = await SignInAsync(Ona, guest: null);
        await SaveAsync(ona.Id, Answered("w-kava"), Known("w-kava"));

        // It knows the other tables, but not this one.
        await Database.ExecuteAsync(
            $"""
            DELETE FROM progress.answers;
            DELETE FROM progress.item_memory;
            DELETE FROM accounts.users;
            DELETE FROM progress.learners WHERE id = '{ona.Id}';
            """);

        Assert.Equal(0, await Database.QueryAsync<long>("SELECT count(*) FROM progress.known_changes"));
    }

    [PostgresFact]
    public async Task ErasingKeepsAReportButNotWhatItWasAbout()
    {
        var ona = await SignInAsync(Ona, guest: null);
        var jonas = await SignInAsync(Jonas, guest: null);
        await SaveAsync(ona.Id, Answered("w-kava"));
        await SaveAsync(jonas.Id, Answered("w-kava"));
        await Database.ExecuteAsync(
            "INSERT INTO progress.reports (id, item_id, exercise, problem, course_version, answer_id, reported_at) "
            + "SELECT learner_id, 'w-kava', 'typing', 'Answer', 1, event_id, now() FROM progress.answers");

        Assert.True((await EraseAsync(ona.Id)).IsErased);

        Assert.Equal(2, await Database.QueryAsync<long>("SELECT count(*) FROM progress.reports"));
        Assert.Equal(jonas.Id, await Database.QueryAsync<Guid>("SELECT id FROM progress.reports WHERE answer_id IS NOT NULL"));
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

    private Task<bool> ExistsAsync(ProvenIdentity person) =>
        RunAsync<IAccountStore, bool>(accounts => accounts.ExistsAsync(person, default));

    private async Task<string[]> FindWaysAsync(Guid learner)
    {
        var ways = await RunAsync<IAccountStore, IReadOnlyList<WayToSignIn>>(
            accounts => accounts.FindWaysToSignInAsync(learner, default));
        return [.. ways.Select(way => $"{way.Way} {way.Address}")];
    }

    private async Task<string> AddAsync(RememberedLearner learner, ProvenIdentity person)
    {
        var (outcome, addresses) = await RunAsync<IAccountStore, AddedWay>(
            accounts => accounts.AddWayAsync(learner, person, default));
        return string.Join(' ', [outcome.ToString(), .. addresses.Select(address => address.Value)]);
    }

    private async Task<string?> DeleteAsync(RememberedLearner learner)
    {
        var (outcome, addresses) = await RunAsync<IAccountStore, DeletedAccount>(
            accounts => accounts.DeleteAsync(learner, Now, default));
        return outcome is DeleteOutcome.Deleted ? string.Join(' ', addresses!) : null;
    }

    private Task<string> ReadEmailAsync() => Database.QueryAsync<string>("SELECT email FROM accounts.users");

    [PostgresFact]
    public async Task AnAnswerToTheOfferWaitsForWhoeverIsChangingTheAccount()
    {
        var ona = await SignInAsync(Ona, null);
        await using var connection = new NpgsqlConnection(Database.ConnectionString);
        await connection.OpenAsync();
        await using var transaction = await connection.BeginTransactionAsync();
        await using var command = connection.CreateCommand();

        // Like a sign-in that saves a new address, it writes the whole account.
        command.CommandText = $"SELECT 1 FROM progress.learners WHERE id = '{ona.Id}' FOR UPDATE";
        await command.ExecuteNonQueryAsync();

        var answering = RunAsync<IAccountStore, bool>(async accounts =>
        {
            await accounts.AnswerOfferAsync(ona.Id, Now, default);
            return true;
        });
        await Task.Delay(300);
        Assert.False(answering.IsCompleted);
        command.CommandText = $"UPDATE accounts.users SET offer_answered_at = NULL WHERE learner_id = '{ona.Id}'";
        await command.ExecuteNonQueryAsync();
        await transaction.CommitAsync();
        await answering;

        Assert.False(await RunAsync<IAccountStore, bool>(accounts => accounts.IsOfferDueAsync(ona.Id, default)));
    }
}
