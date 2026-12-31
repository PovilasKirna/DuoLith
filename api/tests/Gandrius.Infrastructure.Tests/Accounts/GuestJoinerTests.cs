using System.Collections.Immutable;
using Gandrius.Application.Accounts;
using Gandrius.Application.Progress;
using Gandrius.Domain.Progress;
using Gandrius.Tests.Support;

namespace Gandrius.Infrastructure.Tests.Accounts;

/// <summary>Someone has an account from their laptop, and now signs in on a phone that they used as a guest.</summary>
public sealed class GuestJoinerTests : AccountTest
{
    private readonly GuestKey _phoneKey = NewKey();

    [PostgresTheory]
    [InlineData(1)]
    [InlineData(2)]
    [InlineData(3)]
    public async Task GivesTheSameAsIfOnePersonHadDoneItAll(int seed)
    {
        var random = new Random(seed);
        var (account, phone, expected) = (await SignInAsync(Ona, null), await FindLearnerAsync(_phoneKey), await FindLearnerAsync());
        var events = RandomEvents(random, 200).ToLookup(_ => random.Next(2) == 0);
        await SaveAsync(account.Id, [.. events[true]]);
        await SaveAsync(phone, [.. events[false]]);
        await SaveAsync(expected, [.. events[true], .. events[false]]);

        Assert.Equal(GuestOutcome.Joined, await JoinAsync(account, _phoneKey, add: true));

        var joined = (await ReadAsync(account.Id))!;
        AssertSame((await ReadAsync(expected))!.Progress, joined.Progress);
        Assert.Equal(2, joined.Revision);

        // The lessons that a device sends later fit in as well.
        var late = Finished("maistas-2", Now.AddDays(-3));
        await SaveAsync(expected, late);
        AssertSame((await ReadAsync(expected))!.Progress, (await SaveAsync(account.Id, late)).Progress);
    }

    [PostgresFact]
    public async Task AtTheSameTimeTheAccountComesFirst()
    {
        var (account, phone) = (await SignInAsync(Ona, null), await FindLearnerAsync(_phoneKey));
        await SaveAsync(phone, Answered("w-kava"));
        await SaveAsync(account.Id, Answered("w-arbata", at: Now.AddHours(-1)), Answered("w-kava", isRight: false));

        await JoinAsync(account, _phoneKey, add: true);

        // The other way round, it would be 0.
        Assert.Equal(1, (await ReadAsync(account.Id))!.Progress.Items["w-kava"].Strength);
    }

    [PostgresFact]
    public async Task NothingChangesUntilTheLearnerHasAnswered()
    {
        var (account, phone) = (await SignInAsync(Ona, null), await FindLearnerAsync(_phoneKey));
        await SaveAsync(phone, Answered("w-kava"));

        Assert.Equal(GuestOutcome.Ask, await JoinAsync(account, _phoneKey, add: null));

        Assert.Equal(0, (await ReadAsync(account.Id))!.Revision);
        Assert.Equal(2, (await SaveAsync(phone, Answered("w-kava"))).Revision);
    }

    [PostgresTheory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task AsksAlsoWhenOnlyTheBrowserHasTheProgress(bool isKnown)
    {
        var account = await SignInAsync(Ona, null);
        if (isKnown)
        {
            await FindLearnerAsync(_phoneKey);
        }

        Assert.Equal(GuestOutcome.Ask, await JoinAsync(account, _phoneKey, add: null, hasUnsent: true));
        Assert.Equal(GuestOutcome.LeftOut, await JoinAsync(account, _phoneKey, add: false, hasUnsent: true));
        Assert.Equal(GuestOutcome.LeftOut, await JoinAsync(account, _phoneKey, add: null, hasUnsent: true));
    }

    [PostgresTheory]
    [InlineData(true, GuestOutcome.Joined, 1)]
    [InlineData(false, GuestOutcome.LeftOut, 0)]
    public async Task AskingAgainGivesTheSameAnswerAndChangesNothing(bool add, GuestOutcome outcome, int items)
    {
        var (account, phone) = (await SignInAsync(Ona, null), await RememberAsync(_phoneKey));
        await SaveAsync(phone.Id, Answered("w-kava"));

        foreach (var answer in new bool?[] { add, add, null, !add })
        {
            Assert.Equal(outcome, await JoinAsync(account, _phoneKey, answer));
        }

        var progress = (await ReadAsync(account.Id))!;
        Assert.Equal((items, items), (progress.Progress.Items.Count, progress.Revision));

        // The guest is gone, with everything still there.
        Assert.True(await IsDeletedAsync(phone.Id));
        Assert.False(await IsStillValidAsync(phone));
        Assert.Null(await CreateAsync(_phoneKey));
        Assert.Single((await ReadAsync(phone.Id))!.Progress.Items);
    }

    [PostgresFact]
    public async Task AKeyThatTheBrowserNeverSentEndsAsWell()
    {
        var account = await SignInAsync(Ona, null);

        Assert.Equal(GuestOutcome.Joined, await JoinAsync(account, _phoneKey, add: null));

        Assert.Null(await CreateAsync(_phoneKey));
        Assert.Equal(GuestOutcome.Joined, await JoinAsync(account, _phoneKey, add: false));
    }

    [PostgresFact]
    public async Task ARequestWhileTheKeyEndsMakesNobody()
    {
        var account = await SignInAsync(Ona, null);
        await Database.ExecuteAsync(
            """
            CREATE FUNCTION wait() RETURNS trigger LANGUAGE plpgsql AS 'BEGIN PERFORM pg_sleep(1); RETURN new; END';
            CREATE TRIGGER wait BEFORE INSERT ON accounts.ended_guest_keys FOR EACH ROW EXECUTE FUNCTION wait();
            """);

        var ending = JoinAsync(account, _phoneKey, add: null);
        await Task.Delay(500);
        var late = await CreateAsync(_phoneKey);

        Assert.Equal(GuestOutcome.Joined, await ending);
        Assert.Null(late);
    }

    [PostgresTheory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task ASignInThatWasOnItsWayDoesNotTakeOverAGuestWhoIsGone(bool add)
    {
        var (account, phone) = (await SignInAsync(Ona, null), await FindLearnerAsync(_phoneKey));
        await SaveAsync(phone, Answered("w-kava"));
        await JoinAsync(account, _phoneKey, add);

        var jonas = await SignInAsync(Jonas, phone);

        Assert.NotEqual(phone, jonas.Id);
        Assert.Equal(0, (await ReadAsync(jonas.Id))!.Revision);
        Assert.True(await IsDeletedAsync(phone));
        Assert.True((await EraseAsync(account.Id)).IsErased);
    }

    [PostgresFact]
    public async Task AnIdThatTheAccountHasForSomethingElseCountsOnce()
    {
        var (account, phone) = (await SignInAsync(Ona, null), await FindLearnerAsync(_phoneKey));
        var lesson = Finished("maistas-1");
        await SaveAsync(account.Id, lesson);
        await SaveAsync(phone, Answered("w-kava") with { Id = lesson.Id }, Answered("w-suo"));

        await JoinAsync(account, _phoneKey, add: true);

        Assert.Equal(["w-suo"], (await ReadAsync(account.Id))!.Progress.Items.Keys);
    }

    [PostgresFact]
    public async Task TwoTabsJoinTheGuestOnce()
    {
        var (account, phone) = (await SignInAsync(Ona, null), await FindLearnerAsync(_phoneKey));
        await SaveAsync(phone, Finished("maistas-1"));

        var outcomes = await Task.WhenAll(Enumerable.Range(0, 5).Select(_ => JoinAsync(account, _phoneKey, add: true)));

        Assert.All(outcomes, outcome => Assert.Equal(GuestOutcome.Joined, outcome));
        Assert.Equal(1, (await ReadAsync(account.Id))!.Progress.LessonsDone["maistas-1"]);
    }

    [PostgresFact]
    public async Task TheFirstQuestionsAreNoProgressAndDoNotReplaceTheSettings()
    {
        var (account, phone) = (await SignInAsync(Ona, null), await FindLearnerAsync(_phoneKey));
        var own = LearnerSettings.Default with { DailyGoal = 50 };
        await SaveAsync(account.Id, Changed(own, Now.AddDays(-9)));
        await SaveAsync(
            phone,
            Changed(LearnerSettings.Default with { DailyGoal = 10 }),
            new PlacementAnswered(Guid.NewGuid(), "w-kava", IsRight: true, new Attempt("typing", "kava"), Now));

        Assert.Equal(GuestOutcome.Joined, await JoinAsync(account, _phoneKey, add: null));

        Assert.Equal(own, (await ReadAsync(account.Id))!.Settings);
        Assert.Equal(own, (await SaveAsync(account.Id, Answered("w-kava", at: Now.AddDays(-1)))).Settings);
        Assert.Equal(1, await Database.QueryAsync<long>(
            $"SELECT count(*) FROM progress.placement_answers WHERE learner_id = '{account.Id}' AND guest_id = '{phone}'"));
    }

    [PostgresFact]
    public async Task OldEventsDoNotUndoWhatTheOtherSidesImportKnows()
    {
        var (account, phone) = (await SignInAsync(Ona, null), await FindLearnerAsync(_phoneKey));
        await ImportAsync(account.Id, Totals(hearts: 5, ("w-kava", 4)), at: Now.AddDays(-2));
        await SaveAsync(
            phone,
            Answered("w-kava", isRight: false, at: Now.AddDays(-3)),
            Answered("w-arbata", at: Now.AddDays(-3)),
            Finished("maistas-1", Now.AddDays(-3)),
            Answered("w-kava", at: Now.AddDays(-1)));

        await JoinAsync(account, _phoneKey, add: true);

        // Only the last answer is from after the import.
        var joined = (await ReadAsync(account.Id))!;
        Assert.Equal((5, 1), (joined.Progress.Items["w-kava"].Strength, joined.Progress.Items["w-arbata"].Strength));
        Assert.Equal((1, 25), (joined.Progress.LessonsDone["maistas-1"], joined.Progress.XpByDay.Values.Sum()));
        Assert.Equal((Hearts.Full, ImportedSettings), (joined.Progress.Hearts, joined.Settings));
    }

    [PostgresFact]
    public async Task ThatAlsoCountsForWhatADeviceOfTheAccountSendsLater()
    {
        var (account, phone) = (await SignInAsync(Ona, null), await FindLearnerAsync(_phoneKey));
        await ImportAsync(phone, Totals(hearts: 5, ("w-kava", 4)), at: Now.AddDays(-2));
        await JoinAsync(account, _phoneKey, add: true);

        var saved = await SaveAsync(account.Id, Answered("w-kava", isRight: false, at: Now.AddDays(-3)));
        Assert.Equal((4, Hearts.Full), (saved.Progress.Items["w-kava"].Strength, saved.Progress.Hearts));

        saved = await SaveAsync(account.Id, Answered("w-kava", isRight: false, at: Now.AddDays(-1)));
        Assert.Equal(3, saved.Progress.Items["w-kava"].Strength);
        Assert.Equal(LearnerSettings.Default, saved.Settings);
    }

    [PostgresFact]
    public async Task WhatABrowserDidBeforeItsOwnImportArrivedStillCounts()
    {
        // It had no connection for a while. The import was made first.
        var (account, phone) = (await SignInAsync(Ona, null), await FindLearnerAsync(_phoneKey));
        await ImportAsync(phone, Totals(hearts: 5, ("w-kava", 4)));
        await SaveAsync(phone, Answered("w-kava", isRight: false, at: Now.AddHours(-1)));

        await JoinAsync(account, _phoneKey, add: true);

        Assert.Equal(3, (await ReadAsync(account.Id))!.Progress.Items["w-kava"].Strength);
    }

    [PostgresFact]
    public async Task TwoImportsStartTogether()
    {
        var (account, phone) = (await SignInAsync(Ona, null), await FindLearnerAsync(_phoneKey));
        await ImportAsync(account.Id, Totals(hearts: 2, ("w-kava", 1), ("w-arbata", 3)), at: Now.AddDays(-2));
        await ImportAsync(phone, Totals(hearts: 4, ("w-kava", 3), ("w-arbata", 1)));

        await JoinAsync(account, _phoneKey, add: true);

        var joined = (await ReadAsync(account.Id))!.Progress;
        Assert.Equal((3, 3), (joined.Items["w-kava"].Strength, joined.Items["w-arbata"].Strength));
        Assert.Equal((2, 30), (joined.LessonsDone["raides-1"], joined.XpOn(Today.AddDays(-5))));

        // The two hearts of the laptop have grown back since.
        Assert.Equal(4, joined.Hearts.Count);
        AssertSame(joined, (await SaveAsync(account.Id, Answered("w-kava", at: Now.AddDays(-1)))).Progress);
    }

    [PostgresFact]
    public async Task AWordIsKnownIfEitherOfTwoImportsSaysSo()
    {
        var (account, phone) = (await SignInAsync(Ona, null), await FindLearnerAsync(_phoneKey));
        var mine = Totals(hearts: 5, ("w-kava", 1));
        await ImportAsync(account.Id, mine with
        {
            Items = mine.Items.SetItem("w-kava", mine.Items["w-kava"] with { KnownAt = Now.AddDays(-4) }),
        });
        await ImportAsync(phone, Totals(hearts: 5, ("w-kava", 3)));

        await JoinAsync(account, _phoneKey, add: true);

        Assert.Equal(
            new ItemMemory(3, Now.AddDays(3), Now.AddDays(-4)), (await ReadAsync(account.Id))!.Progress.Items["w-kava"]);
    }

    [PostgresFact]
    public async Task AWordStaysKnownWhenALaterImportDoesNotSaySo()
    {
        var (account, phone) = (await SignInAsync(Ona, null), await FindLearnerAsync(_phoneKey));
        await SaveAsync(account.Id, Answered("w-kava", at: Now.AddDays(-3)), Known("w-kava", at: Now.AddDays(-2)));
        await ImportAsync(phone, Totals(hearts: 5, ("w-kava", 3)));

        await JoinAsync(account, _phoneKey, add: true);

        Assert.Equal(
            new ItemMemory(3, Now.AddDays(3), Now.AddDays(-2)), (await ReadAsync(account.Id))!.Progress.Items["w-kava"]);
    }

    [PostgresFact]
    public async Task TakingAWordBackDoesNotUndoALaterMarkOfAnImport()
    {
        var (account, phone) = (await SignInAsync(Ona, null), await FindLearnerAsync(_phoneKey));
        await SaveAsync(
            account.Id, Answered("w-kava", at: Now.AddDays(-4)), Known("w-kava", isKnown: false, at: Now.AddDays(-3)));
        var totals = Totals(hearts: 5, ("w-kava", 3));
        await ImportAsync(phone, totals with
        {
            Items = totals.Items.SetItem("w-kava", totals.Items["w-kava"] with { KnownAt = Now.AddDays(-1) }),
        });

        await JoinAsync(account, _phoneKey, add: true);

        Assert.Equal(Now.AddDays(-1), (await ReadAsync(account.Id))!.Progress.Items["w-kava"].KnownAt);
    }

    [PostgresFact]
    public async Task AMissTakesAMarkBackAlsoBeforeALaterImport()
    {
        var (account, phone) = (await SignInAsync(Ona, null), await FindLearnerAsync(_phoneKey));
        await SaveAsync(
            account.Id,
            Answered("w-kava", at: Now.AddDays(-4)),
            Known("w-kava", at: Now.AddDays(-3)),
            Answered("w-kava", isRight: false, at: Now.AddDays(-2)));
        await ImportAsync(phone, Totals(hearts: 5, ("w-kava", 3)));

        await JoinAsync(account, _phoneKey, add: true);

        Assert.Equal(new ItemMemory(3, Now.AddDays(3)), (await ReadAsync(account.Id))!.Progress.Items["w-kava"]);
    }

    [PostgresFact]
    public async Task OfTwoMarksTheNewerCounts()
    {
        var (account, phone) = (await SignInAsync(Ona, null), await FindLearnerAsync(_phoneKey));
        await ImportAsync(account.Id, KnownSince(Now.AddDays(-5)), at: Now.AddDays(-4));
        await SaveAsync(account.Id, Known("w-kava", isKnown: false, at: Now.AddDays(-3)));
        await ImportAsync(phone, KnownSince(Now.AddDays(-1)));

        await JoinAsync(account, _phoneKey, add: true);

        Assert.Equal(Now.AddDays(-1), (await ReadAsync(account.Id))!.Progress.Items["w-kava"].KnownAt);

        LearnerProgress KnownSince(DateTimeOffset at)
        {
            var totals = Totals(hearts: 5, ("w-kava", 3));
            return totals with
            {
                Items = totals.Items.SetItem("w-kava", totals.Items["w-kava"] with { KnownAt = at }),
            };
        }
    }

    [PostgresFact]
    public async Task EarlierGoldKeepsItsXpAndItsDayWhenAnImportHasItLater()
    {
        var (account, phone) = (await SignInAsync(Ona, null), await FindLearnerAsync(_phoneKey));
        var (monday, tuesday) = (Now.AddDays(-2), Now.AddDays(-1));
        await SaveAsync(account.Id, Finished("raides-1", part: 3, parts: 3, isHard: true, mistakes: 0, at: monday));
        await ImportAsync(phone, Totals(5) with
        {
            GoldAt = ImmutableDictionary<string, DateTimeOffset>.Empty.Add("raides-1", tuesday),
        });

        await JoinAsync(account, _phoneKey, add: true);

        var joined = (await ReadAsync(account.Id))!.Progress;
        Assert.Equal([KeyValuePair.Create("raides-1", monday)], joined.GoldAt);
        Assert.Equal(25, joined.XpOn(DateOnly.FromDateTime(monday.UtcDateTime)));
    }

    [PostgresFact]
    public async Task OfTwoImportsTheFurtherStepAndTheEarlierGoldCount()
    {
        var (account, phone) = (await SignInAsync(Ona, null), await FindLearnerAsync(_phoneKey));
        await ImportAsync(account.Id, With(gold: Now.AddDays(-3), ("raides-p1", 2), ("raides-2", 1), ("seima-1", 1)));
        await ImportAsync(phone, With(gold: Now.AddDays(-4), ("raides-p1", 1), ("raides-2", 2)) with
        {
            LessonsDone = ImmutableDictionary<string, int>.Empty.Add("raides-1", 1).Add("seima-1", 1),
        });

        await JoinAsync(account, _phoneKey, add: true);

        var joined = (await ReadAsync(account.Id))!.Progress;
        Assert.Equal([("raides-2", 2), ("raides-p1", 2)], joined.PartsDone.Select(step => (step.Key, step.Value)).Order());
        Assert.Equal([KeyValuePair.Create("raides-1", Now.AddDays(-4))], joined.GoldAt);

        static LearnerProgress With(DateTimeOffset gold, params (string Step, int Parts)[] started) => Totals(5) with
        {
            PartsDone = started.ToImmutableDictionary(step => step.Step, step => step.Parts),
            GoldAt = ImmutableDictionary<string, DateTimeOffset>.Empty.Add("raides-1", gold),
        };
    }

    [PostgresTheory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task AnImportThatNeverArrivedComesAlongWithTheYes(bool isKnown)
    {
        var account = await SignInAsync(Ona, null);
        await SaveAsync(account.Id, Answered("w-arbata"), Finished("raides-1"));
        if (isKnown)
        {
            await FindLearnerAsync(_phoneKey);
        }

        var import = Check(Totals(hearts: 5, ("w-kava", 4)), Guid.NewGuid());
        Assert.Equal(GuestOutcome.Ask, await JoinAsync(account, _phoneKey, add: null, hasUnsent: true, import));
        Assert.Equal(GuestOutcome.Joined, await JoinAsync(account, _phoneKey, add: true, hasUnsent: true, import));
        Assert.Equal(GuestOutcome.Joined, await JoinAsync(account, _phoneKey, add: true, hasUnsent: true, import));

        var joined = (await ReadAsync(account.Id))!;
        Assert.Equal((4, 2), (joined.Progress.Items["w-kava"].Strength, joined.Progress.LessonsDone["raides-1"]));
        Assert.Equal((15, LearnerSettings.Default), (joined.Progress.XpOn(Today.AddDays(-5)), joined.Settings));
        AssertSame(joined.Progress, (await SaveAsync(account.Id, Answered("w-arbata", at: Now.AddDays(-9)))).Progress with
        {
            Items = joined.Progress.Items,
        });
    }

    [PostgresFact]
    public async Task OnlyTheOwnerOfTheAccountCanAddAGuest()
    {
        var account = await SignInAsync(Ona, null);
        var guest = await RememberAsync(NewKey());
        await SaveAsync(await FindLearnerAsync(_phoneKey), Answered("w-kava"));

        Assert.Equal(GuestOutcome.NoAccount, await JoinAsync(guest, _phoneKey, add: true));
        Assert.Null(await JoinAsync(account with { Stamp = Guid.NewGuid() }, _phoneKey, add: true));

        // The laptop's guest already is Jonas, and nobody has ever seen the last key.
        var laptopKey = NewKey();
        await SignInAsync(Jonas, await FindLearnerAsync(laptopKey));
        Assert.Equal(GuestOutcome.LeftOut, await JoinAsync(account, laptopKey, add: true));
        Assert.Equal(GuestOutcome.Joined, await JoinAsync(account, NewKey(), add: null));
        Assert.Empty((await ReadAsync(account.Id))!.Progress.Items);
    }

    [PostgresFact]
    public async Task TheInsightsCountOnePersonOnce()
    {
        var (account, phone) = (await SignInAsync(Ona, null), await FindLearnerAsync(_phoneKey));
        await SaveAsync(account.Id, Answered("w-kava"));
        await SaveAsync(phone, Answered("w-kava"), Finished("maistas-1"));

        await JoinAsync(account, _phoneKey, add: true);

        Assert.Equal(2, await Database.QueryAsync<long>("SELECT count(*) FROM insights.answers"));
        Assert.Equal("1 learners, 1 lessons, 2 answers", await Database.QueryAsync<string>(
            "SELECT learners || ' learners, ' || lessons_finished || ' lessons, ' || answers || ' answers' FROM insights.weeks"));
    }

    private static LearnerProgress Totals(int hearts, params (string Item, int Strength)[] items) => new(
        ImmutableDictionary<string, int>.Empty.Add("raides-1", 1),
        ImmutableDictionary<DateOnly, int>.Empty.Add(Today.AddDays(-5), 15),
        hearts == Hearts.Full.Count ? Hearts.Full : new Hearts(hearts, Now.AddMinutes(10)),
        items.ToImmutableDictionary(item => item.Item, item => new ItemMemory(item.Strength, Now.AddDays(item.Strength))));

    private Task<RememberedLearner?> CreateAsync(GuestKey key) =>
        RunAsync<CreateGuest, RememberedLearner?>(create => create.ExecuteAsync(key, default));
}
