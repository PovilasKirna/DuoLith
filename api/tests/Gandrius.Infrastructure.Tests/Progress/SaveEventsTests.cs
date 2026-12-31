using Gandrius.Application.Course;
using Gandrius.Application.Progress;
using Gandrius.Domain.Course;
using Gandrius.Domain.Progress;
using Gandrius.Tests.Support;
using Npgsql;

namespace Gandrius.Infrastructure.Tests.Progress;

public sealed class SaveEventsTests : ProgressTest
{
    [PostgresFact]
    public async Task TheSameBatchTwiceCountsOnce()
    {
        var learner = await FindLearnerAsync();
        ProgressEvent[] events = [Answered("w-kava", isRight: false), Finished("maistas-1")];

        var first = await SaveAsync(learner, events);
        var second = await SaveAsync(learner, events);

        Assert.Equal((1, 1), (first.Revision, second.Revision));
        Assert.Equal(4, second.Progress.Hearts.Count);
        Assert.Equal(10, second.Progress.XpOn(Today));
        AssertSame(first.Progress, second.Progress);
    }

    [PostgresFact]
    public async Task TheSameBatchAtTheSameTimeCountsOnce()
    {
        var learner = await FindLearnerAsync();
        ProgressEvent[] events = [Answered("w-kava", isRight: false), Finished("maistas-1")];
        await using var source = NpgsqlDataSource.Create(Database.ConnectionString);
        await using var other = await source.OpenConnectionAsync();
        await using var busy = await other.BeginTransactionAsync();
        await using var takeLock = new NpgsqlCommand("SELECT id FROM progress.learners FOR UPDATE", other);
        await takeLock.ExecuteNonQueryAsync();

        var both = Task.WhenAll(SaveAsync(learner, events), SaveAsync(learner, events));
        await Task.Delay(500);
        Assert.False(both.IsCompleted);
        await busy.CommitAsync();

        Assert.All(await both, saved => Assert.Equal((1, 10), (saved.Revision, saved.Progress.XpOn(Today))));
    }

    [PostgresFact]
    public async Task ALostAnswerToTheCommitDoesNotCountTwice()
    {
        var learner = await FindLearnerAsync();
        Watch.LoseNextCommit = true;

        var saved = await SaveAsync(learner, Finished("maistas-1"));

        Assert.False(Watch.LoseNextCommit);
        Assert.Equal((1, 10), (saved.Revision, saved.Progress.XpOn(Today)));
    }

    [PostgresFact]
    public async Task AnIdCountsOnceInABatchAndBelongsToOneLearner()
    {
        var (one, other) = (await FindLearnerAsync(), await FindLearnerAsync());
        var lesson = Finished("maistas-1");
        var sameId = Answered("w-kava") with { Id = lesson.Id };

        Assert.Equal(10, (await SaveAsync(one, lesson, lesson, sameId)).Progress.XpOn(Today));
        Assert.Empty((await SaveAsync(one, sameId)).Progress.Items);
        Assert.Equal(10, (await SaveAsync(other, lesson)).Progress.XpOn(Today));
    }

    [PostgresFact]
    public async Task WhatWasAnsweredIsSavedAndStaysWhenEverythingIsWorkedOutAgain()
    {
        var learner = await FindLearnerAsync();
        var typed = Answered("w-kava", isRight: false) with
        {
            Attempt = new Attempt("typing", "kawa"),
            LessonId = "maistas-p1",
            CourseVersion = 1,
        };
        await SaveAsync(learner, typed, Answered("w-suo"));

        await SaveAsync(learner, Answered("w-kava", at: Now.AddDays(-1)) with { Attempt = new Attempt("match", null) });

        Assert.Equal(
            "match:- - -, typing:kawa maistas-p1 1, -:- - -",
            await Database.QueryAsync<string>(
                "SELECT string_agg(coalesce(exercise, '-') || ':' || coalesce(given, '-') || ' ' || coalesce(lesson_id, '-') || ' ' || coalesce(course_version::text, '-'), ', ' ORDER BY answered_at, position) FROM progress.answers"));
    }

    [PostgresFact]
    public async Task AStepIsStartedUntilItsLastLessonAndCanThenTurnToGold()
    {
        var learner = await FindLearnerAsync();

        var started = (await SaveAsync(learner, Finished("maistas-1", 1, 3), Finished("maistas-1", 2, 3))).Progress;
        Assert.Equal((2, 0), (started.PartsDone["maistas-1"], started.LessonsDone.Count));
        AssertSame(started, (await ReadAsync(learner))!.Progress);

        var done = (await SaveAsync(learner, Finished("maistas-1", 3, 3))).Progress;
        Assert.Equal((0, 1, 0), (done.PartsDone.Count, done.LessonsDone["maistas-1"], done.GoldAt.Count));
        AssertSame(done, (await ReadAsync(learner))!.Progress);

        var golden = (await SaveAsync(learner, Finished("maistas-1", 3, 3, isHard: true, mistakes: 0))).Progress;
        Assert.Equal(Now, golden.GoldAt["maistas-1"]);
        AssertSame(golden, (await ReadAsync(learner))!.Progress);
        Assert.Equal(
            "1/3 false 10, 2/3 false 10, 3/3 false 10, 3/3 true 25",
            await Database.QueryAsync<string>(
                "SELECT string_agg(concat(part, '/', parts, ' ', is_hard::text, ' ', xp), ', ' ORDER BY position) FROM progress.finished_lessons"));
    }

    [PostgresFact]
    public async Task AKnownWordKeepsItsStrengthUntilItIsMissedOrTakenBack()
    {
        var learner = await FindLearnerAsync();
        await SaveAsync(learner, Answered("w-kava", at: Now.AddHours(-5)), Known("w-kava", at: Now.AddHours(-4)));

        var known = new ItemMemory(1, Now.AddHours(18), Now.AddHours(-4));
        Assert.Equal(known, (await ReadAsync(learner))!.Progress.Items["w-kava"]);

        var right = await SaveAsync(learner, Answered("w-kava", at: Now.AddHours(-3)));
        Assert.Equal((2, known.KnownAt), (right.Progress.Items["w-kava"].Strength, right.Progress.Items["w-kava"].KnownAt));

        var missed = await SaveAsync(learner, Answered("w-kava", isRight: false, at: Now.AddHours(-2)));
        Assert.Null(missed.Progress.Items["w-kava"].KnownAt);

        await SaveAsync(learner, Known("w-kava", at: Now.AddHours(-1)));
        await SaveAsync(learner, Known("w-kava", isKnown: false));
        Assert.Null((await ReadAsync(learner))!.Progress.Items["w-kava"].KnownAt);
    }

    [PostgresTheory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task WhatABrowserSendsAfterItsOwnImportIsNewerWhateverItsClockSays(bool isMiss)
    {
        var learner = await FindLearnerAsync();
        var memory = new ItemMemory(2, Now.AddDays(3), KnownAt: Now);
        await ImportAsync(learner, LearnerProgress.Blank with { Items = LearnerProgress.Blank.Items.Add("w-kava", memory) });

        var miss = Answered("w-kava", isRight: false, at: Now.AddHours(-1));
        await SaveAsync(learner, isMiss
            ? miss with { Answer = miss.Answer with { IsRepeat = true } }
            : Known("w-kava", isKnown: false, at: Now.AddHours(-1)));

        Assert.Equal(memory with { KnownAt = null }, (await ReadAsync(learner))!.Progress.Items["w-kava"]);
    }

    [PostgresFact]
    public async Task AKnownWordThatIsMissedLaterInALessonIsNotKnownAnyMore()
    {
        var learner = await FindLearnerAsync();
        await SaveAsync(learner, Answered("w-kava", at: Now.AddHours(-3)), Known("w-kava", at: Now.AddHours(-2)));
        var right = await SaveAsync(learner, Answered("w-kava", at: Now.AddHours(-1)));

        var again = Answered("w-kava", isRight: false);
        var missed = await SaveAsync(learner, again with { Answer = again.Answer with { IsRepeat = true } });

        Assert.Equal(right.Progress.Items["w-kava"] with { KnownAt = null }, missed.Progress.Items["w-kava"]);
    }

    [PostgresFact]
    public async Task AWordTheyHaveNeverMetCannotBeKnown()
    {
        var saved = await SaveAsync(await FindLearnerAsync(), Known("w-kava"));

        Assert.Empty(saved.Progress.Items);
    }

    [PostgresFact]
    public async Task APlacementTestIsSavedOnceAndChangesNoProgress()
    {
        var learner = await FindLearnerAsync();
        var before = await SaveAsync(learner, Answered("w-kava", isRight: false));
        var test = new PlacementAnswered(
            Guid.NewGuid(), "w-kava", IsRight: false, new Attempt("sentence", "kava be cukrus"), Now.AddDays(-1));

        await SaveAsync(learner, test);
        var after = await SaveAsync(learner, test);

        AssertSame(before.Progress, after.Progress);
        Assert.Equal(
            "w-kava false sentence: kava be cukrus",
            await Database.QueryAsync<string>(
                "SELECT string_agg(item_id || ' ' || is_right || ' ' || exercise || ': ' || given, ', ') FROM progress.placement_answers"));
    }

    [PostgresFact]
    public async Task EventsAreAppliedInTheOrderGiven()
    {
        var (one, other) = (await FindLearnerAsync(), await FindLearnerAsync());
        var (right, wrong) = (Answered("w-kava"), Answered("w-kava", isRight: false));

        Assert.Equal(1, (await SaveAsync(one, wrong, right)).Progress.Items["w-kava"].Strength);
        Assert.Equal(0, (await SaveAsync(other, right, wrong)).Progress.Items["w-kava"].Strength);

        await SaveAsync(other, Finished("maistas-1"), Answered("w-kava"));
        Assert.Equal("0 answer, 1 answer, 2 lesson, 3 answer", await Database.QueryAsync<string>(
            $"""
            SELECT string_agg(position || ' ' || what, ', ' ORDER BY position) FROM (
                SELECT learner_id, position, 'answer' AS what FROM progress.answers
                UNION ALL SELECT learner_id, position, 'lesson' FROM progress.finished_lessons) AS history
            WHERE learner_id = '{other}'
            """));
    }

    [PostgresFact]
    public async Task ALateCopyOfAnOldSettingsChangeUndoesNothing()
    {
        var learner = await FindLearnerAsync();
        var first = Changed(new LearnerSettings(10, SoundEffects: true, Haptics: true, new StartingPoint("family", 1)));
        var second = Changed(new LearnerSettings(50, SoundEffects: false, Haptics: false, new StartingPoint("family", 3)));

        await SaveAsync(learner, first);
        await SaveAsync(learner, Answered("w-kava"), second);
        var saved = await SaveAsync(learner, first);

        Assert.Equal(second.Settings, saved.Settings);
        Assert.Equal(2, saved.Revision);
        Assert.Equal(second.Settings, (await ReadAsync(learner))!.Settings);
        Assert.Equal("0 10 family 1, 2 50 family 3", await Database.QueryAsync<string>(
            """
            SELECT string_agg(concat_ws(' ', position, daily_goal, learning_reason, start_level), ', ' ORDER BY position)
            FROM progress.settings_changes
            """));
    }

    [PostgresFact]
    public async Task TheLastSettingsOfABatchCount()
    {
        var saved = await SaveAsync(
            await FindLearnerAsync(),
            Changed(LearnerSettings.Default with { DailyGoal = 50 }),
            Changed(LearnerSettings.Default with { DailyGoal = 30 }));

        Assert.Equal(LearnerSettings.Default with { DailyGoal = 30 }, saved.Settings);
    }

    [PostgresFact]
    public async Task NothingIsSavedForSomeoneUnknown() =>
        Assert.Null(await SendAsync(Guid.NewGuid(), Answered("w-kava")));

    [PostgresFact]
    public async Task AnOlderBatchThatComesLateDoesNotMakeTheLastVisitEarlier()
    {
        var learner = await FindLearnerAsync();
        await Database.ExecuteAsync("UPDATE progress.learners SET last_seen_at = '2027-01-05 08:00Z'");

        await SaveAsync(learner, Answered("w-kava"));

        Assert.True(await Database.QueryAsync<bool>("SELECT last_seen_at = '2027-01-05 08:00Z' FROM progress.learners"));
    }

    [PostgresFact]
    public async Task ATimeInTheFutureCountsAsTheMomentItArrived()
    {
        var learner = await FindLearnerAsync();

        var saved = await SaveAsync(
            learner,
            Answered("w-kava", isRight: false, at: Now.AddDays(30)),
            Finished("maistas-1", at: Now.AddDays(1), day: Today.AddDays(1)),
            Finished("maistas-1", at: Now.AddDays(30), day: Today.AddDays(30)));

        Assert.Equal(Now, saved.Progress.Items["w-kava"].DueAt);
        Assert.Equal(Now.AddMinutes(30), saved.Progress.Hearts.NextAt);
        Assert.Equal([Today, Today.AddDays(1)], saved.Progress.XpByDay.Keys.Order());
    }

    [PostgresFact]
    public async Task KeepsWhatTheCourseDoesNotKnowAndTheVersionOfTheCourse()
    {
        var learner = await FindLearnerAsync();
        await RewriteAsync("w-kava", new Word("kava", "a coffee"));
        await RunAsync<ReleaseCourse>(release => release.ExecuteAsync(default));

        var saved = await SaveAsync(learner, Answered("w-gone"), Finished("gone-1"), Finished("maistas-r"));

        Assert.Equal(["w-gone"], saved.Progress.Items.Keys);
        Assert.Equal(["gone-1", "maistas-r"], saved.Progress.LessonsDone.Keys.Order());
        Assert.Equal("gone-1 2, maistas-r 2", await Database.QueryAsync<string>(
            "SELECT string_agg(lesson_id || ' ' || course_version, ', ' ORDER BY position) FROM progress.finished_lessons"));
    }

    [PostgresFact]
    public async Task ReadingBackGivesWhatTheRulesGiveInMemory()
    {
        var learner = await FindLearnerAsync();
        var release = await RunAsync<IReleaseStore, Release?>(releases => releases.FindAsync(1, default));
        var batches = RandomEvents(new Random(7), 1000).Chunk(90).ToList();

        var expected = LearnerProgress.Blank;
        foreach (var batch in batches)
        {
            await SaveAsync(learner, batch);
            expected = batch.Aggregate(expected, (progress, next) => next switch
            {
                ItemAnswered answered => progress.After(answered.Answer),
                KnownChanged known => progress.After(known.Change),
                _ => progress.After(((LessonFinished)next).Lesson, release!.Course).Progress,
            });
        }

        var saved = await ReadAsync(learner);
        AssertSame(expected, saved!.Progress);
        Assert.Equal(batches.Count, saved.Revision);
    }

    [PostgresFact]
    public async Task ABigBatchTakesAsManyCommandsAsASmallOne()
    {
        var learner = await FindLearnerAsync();
        var events = RandomEvents(new Random(7), 210).ToArray();
        await SaveAsync(learner); // Reads the course, which stays in memory.

        Watch.Commands = 0;
        await SaveAsync(learner, events[..10]);
        var small = Watch.Commands;
        Watch.Commands = 0;
        await SaveAsync(learner, events[10..]);

        Assert.Equal(small, Watch.Commands);
    }
}
