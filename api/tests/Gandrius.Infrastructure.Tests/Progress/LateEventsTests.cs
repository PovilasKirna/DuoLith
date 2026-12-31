using System.Collections.Immutable;
using Gandrius.Application.Course;
using Gandrius.Application.Progress;
using Gandrius.Domain.Course;
using Gandrius.Domain.Progress;
using Gandrius.Tests.Support;

namespace Gandrius.Infrastructure.Tests.Progress;

/// <summary>Events of a device that was offline, which arrive after later ones of another device.</summary>
public sealed class LateEventsTests : ProgressTest
{
    [PostgresTheory]
    [InlineData(1)]
    [InlineData(2)]
    [InlineData(3)]
    public async Task TheOrderOfArrivalDoesNotMatter(int seed)
    {
        var random = new Random(seed);
        var (ordered, shuffled) = (await FindLearnerAsync(), await FindLearnerAsync());
        var events = RandomEvents(random, 400).ToArray();
        await SaveAsync(ordered, events[..200]);
        await SaveAsync(ordered, events[200..]);

        random.Shuffle(events);
        foreach (var batch in events.Chunk(60))
        {
            await SaveAsync(shuffled, batch);
        }

        AssertSame((await ReadAsync(ordered))!.Progress, (await ReadAsync(shuffled))!.Progress);
        Assert.Equal(await XpOfLessonsAsync(ordered), await XpOfLessonsAsync(shuffled));
    }

    [PostgresFact]
    public async Task EventsWithTheSameTimeKeepTheOrderInWhichTheyWereSaved()
    {
        var learner = await FindLearnerAsync();
        await SaveAsync(learner, Answered("w-kava", isRight: false), Answered("w-kava"));

        var saved = await SaveAsync(learner, Answered("w-arbata", at: Now.AddHours(-1)));

        Assert.Equal(1, saved.Progress.Items["w-kava"].Strength);
        Assert.Equal(2, saved.Revision);
    }

    [PostgresFact]
    public async Task OfTwoDevicesTheLastChangeCountsForAKnownWord()
    {
        var learner = await FindLearnerAsync();
        await SaveAsync(learner, Answered("w-kava", at: Now.AddDays(-2)), Known("w-kava"));

        var saved = await SaveAsync(learner, Known("w-kava", isKnown: false, at: Now.AddHours(-1)));

        Assert.Equal(Now, saved.Progress.Items["w-kava"].KnownAt);
    }

    [PostgresFact]
    public async Task ALateFirstTimeTakesTheHigherXpToItsDay()
    {
        var learner = await FindLearnerAsync();
        await SaveAsync(learner, Finished("maistas-1"));

        var saved = await SaveAsync(learner, Finished("maistas-1", at: Now.AddDays(-1)));

        Assert.Equal((10, 5), (saved.Progress.XpOn(Today.AddDays(-1)), saved.Progress.XpOn(Today)));
        Assert.Equal(2, saved.Progress.LessonsDone["maistas-1"]);
        Assert.Equal("maistas-1 10, maistas-1 5", await XpOfLessonsAsync(learner));
        AssertSame(saved.Progress, (await ReadAsync(learner))!.Progress);
    }

    [PostgresFact]
    public async Task ALateFirstLessonDoesNotOpenAStepAgain()
    {
        var learner = await FindLearnerAsync();
        await SaveAsync(learner, Finished("maistas-1", 3, 3));

        var saved = await SaveAsync(learner, Finished("maistas-1", 1, 3, at: Now.AddHours(-1)));

        Assert.Equal((0, 1), (saved.Progress.PartsDone.Count, saved.Progress.LessonsDone["maistas-1"]));
        AssertSame(saved.Progress, (await ReadAsync(learner))!.Progress);
        Assert.Equal(0, await Database.QueryAsync<long>("SELECT count(*) FROM progress.step_parts"));
    }

    [PostgresFact]
    public async Task GoldStaysAndIsFromTheFirstTimeAlsoWhenThatArrivesLater()
    {
        var learner = await FindLearnerAsync();
        await SaveAsync(learner, Finished("maistas-r", 1, 1, isHard: true, mistakes: 0));

        var earlier = Now.AddDays(-1);
        var saved = await SaveAsync(learner, Finished("maistas-r", 1, 1, isHard: true, mistakes: 0, at: earlier));

        Assert.Equal(earlier, saved.Progress.GoldAt["maistas-r"]);
        Assert.Equal("maistas-r 25, maistas-r 10", await XpOfLessonsAsync(learner));
        AssertSame(saved.Progress, (await ReadAsync(learner))!.Progress);
    }

    [PostgresFact]
    public async Task AnOldReviewKeepsItsXpWhenEverythingIsWorkedOutAgain()
    {
        var learner = await FindLearnerAsync();
        var before = await SaveAsync(learner, Finished("maistas-r", at: Now.AddDays(-2)), Finished("maistas-r"));

        var after = await SaveAsync(learner, Answered("w-kava", at: Now.AddDays(-3)));

        Assert.Equal("maistas-r 10, maistas-r 5", await XpOfLessonsAsync(learner));
        Assert.Empty(after.Progress.GoldAt);
        AssertSame(before.Progress with { Items = after.Progress.Items }, after.Progress);
    }

    [PostgresFact]
    public async Task OlderSettingsDoNotReplaceNewerOnes()
    {
        var learner = await FindLearnerAsync();
        var newer = LearnerSettings.Default with { DailyGoal = 50 };
        await SaveAsync(learner, Changed(newer));

        var saved = await SaveAsync(
            learner, Changed(new LearnerSettings(10, SoundEffects: false, Haptics: false, null), Now.AddDays(-1)));

        Assert.Equal(newer, saved.Settings);
    }

    [PostgresFact]
    public async Task EachLessonKeepsTheCourseItWasSavedWith()
    {
        var learner = await FindLearnerAsync();
        await SaveAsync(learner, Finished("maistas-r", at: Now.AddHours(-1)), Finished("maistas-2"));
        var draft = SmallCourse.Create();
        var (food, plan) = (draft.Topics[0], draft.Topics[1]);
        var oneLesson = new Topic(food.Id, 1, 0, food.Description, [[.. food.Lessons.SelectMany(lines => lines)]], []);
        await RunAsync<ICourseDraftStore>(drafts =>
            drafts.ReplaceAsync(draft with { Topics = [oneLesson, plan] }, default));
        await RunAsync<ReleaseCourse>(release => release.ExecuteAsync(default));

        await SaveAsync(learner, Answered("w-kava", at: Now.AddDays(-1)));

        // The second lesson has left the course, but it was still one from before the review when they finished it.
        Assert.Equal("maistas-r 10, maistas-2 5", await XpOfLessonsAsync(learner));
    }

    [PostgresFact]
    public async Task EverythingStillGoesOnTopOfTheImport()
    {
        var learner = await FindLearnerAsync();
        var import = LearnerProgress.Blank with
        {
            LessonsDone = ImmutableDictionary<string, int>.Empty.Add("raides-1", 2),
            XpByDay = ImmutableDictionary<DateOnly, int>.Empty.Add(Today, 15).Add(Today.AddDays(9), 30),
            Items = ImmutableDictionary<string, ItemMemory>.Empty.Add("w-kava", new ItemMemory(3, Now)),
        };
        await ImportAsync(learner, import);
        await SaveAsync(learner, Answered("w-kava"));

        var saved = await SaveAsync(learner, Answered("w-kava", isRight: false, at: Now.AddMinutes(-9)));

        Assert.Equal(3, saved.Progress.Items["w-kava"].Strength);
        Assert.Equal(2, saved.Progress.LessonsDone["raides-1"]);
        Assert.Equal([Today], saved.Progress.XpByDay.Keys);
        Assert.Equal((ImportedSettings, 3), (saved.Settings, saved.Revision));
    }

    private Task<string> XpOfLessonsAsync(Guid learner) => Database.QueryAsync<string>(
        $"""
        SELECT string_agg(lesson_id || ' ' || xp, ', ' ORDER BY finished_at)
        FROM progress.finished_lessons WHERE learner_id = '{learner}'
        """);
}
