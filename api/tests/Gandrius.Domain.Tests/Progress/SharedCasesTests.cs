using System.Collections.Immutable;
using System.Text.Json;
using System.Text.Json.Serialization;
using Gandrius.Domain.Course;
using Gandrius.Domain.Progress;

namespace Gandrius.Domain.Tests.Progress;

/// <summary>The website has to pass the same cases: test/web/engine/progress-cases.test.ts.</summary>
public sealed class SharedCasesTests
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow,
    };

    private static readonly SharedCases Cases = JsonSerializer.Deserialize<SharedCases>(
        File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "Data", "progress-cases.json")), Json)!;

    private static readonly ReleasedCourse Course = new(
        [new ReleasedLevel(1, "", [.. Cases.Topics.Select(topic => new ReleasedTopic(topic.Id, "", "", "", topic.Lessons))])],
        []);

    public static TheoryData<string> AnswerNames => [.. Cases.Answers.Select(one => one.Name)];

    public static TheoryData<string> KnownNames => [.. Cases.Known.Select(one => one.Name)];

    public static TheoryData<string> FinishedLessonNames => [.. Cases.FinishedLessons.Select(one => one.Name)];

    public static TheoryData<string> HistoryNames => [.. Cases.Histories.Select(one => one.Name)];

    [Theory]
    [MemberData(nameof(AnswerNames))]
    public void AnswersChangeProgress(string name)
    {
        var (_, before, answer, changes) = Cases.Answers.Single(one => one.Name == name);
        var progress = before.ApplyTo(LearnerProgress.Blank);

        AssertSame(changes.ApplyTo(progress), progress.After(answer));
    }

    [Theory]
    [MemberData(nameof(KnownNames))]
    public void SayingThatTheyKnowItChangesProgress(string name)
    {
        var (_, before, change, changes) = Cases.Known.Single(one => one.Name == name);
        var progress = before.ApplyTo(LearnerProgress.Blank);

        AssertSame(changes.ApplyTo(progress), progress.After(change));
    }

    [Theory]
    [MemberData(nameof(FinishedLessonNames))]
    public void FinishedLessonsChangeProgressAndGiveAReward(string name)
    {
        var (_, before, lesson, changes, expectedReward) = Cases.FinishedLessons.Single(one => one.Name == name);
        var progress = before.ApplyTo(LearnerProgress.Blank);

        var (after, reward) = progress.After(lesson, Course);

        AssertSame(changes.ApplyTo(progress), after);
        Assert.Equal(expectedReward, reward);
    }

    [Theory]
    [MemberData(nameof(HistoryNames))]
    public void LessonsAddUpToProgress(string name)
    {
        var (_, events, ends) = Cases.Histories.Single(one => one.Name == name);

        var progress = events.Aggregate(LearnerProgress.Blank, (before, next) => before.After(next, Course).Progress);

        AssertSame(ends.ApplyTo(LearnerProgress.Blank), progress);
    }

    // Records compare dictionaries by reference, so each part is compared by itself.
    private static void AssertSame(LearnerProgress expected, LearnerProgress actual)
    {
        Assert.Equal(expected.LessonsDone, actual.LessonsDone);
        Assert.Equal(expected.XpByDay, actual.XpByDay);
        Assert.Equal(expected.Hearts, actual.Hearts);
        Assert.Equal(expected.Items, actual.Items);
        Assert.Equal(expected.PartsDone, actual.PartsDone);
        Assert.Equal(expected.GoldAt, actual.GoldAt);
    }

    /// <param name="TimeZone">Only for the website, which takes the learner's day from the device's clock.</param>
    private sealed record SharedCases(
        string TimeZone,
        SharedTopic[] Topics,
        AnswerCase[] Answers,
        KnownCase[] Known,
        FinishedLessonCase[] FinishedLessons,
        HistoryCase[] Histories);

    private sealed record SharedTopic(string Id, string[][] Lessons);

    private sealed record AnswerCase(string Name, Changes Before, Answer Event, Changes Changes);

    private sealed record KnownCase(string Name, Changes Before, KnownChange Event, Changes Changes);

    private sealed record FinishedLessonCase(
        string Name, Changes Before, FinishedLesson Event, Changes Changes, LessonReward Reward);

    /// <summary>What a learner has after these lessons, from the beginning.</summary>
    private sealed record HistoryCase(string Name, FinishedLesson[] Events, Changes Ends);

    /// <summary>What isn't mentioned is as in blank progress, or as it was before the event.</summary>
    private sealed record Changes(
        ImmutableDictionary<string, int>? LessonsDone,
        ImmutableDictionary<DateOnly, int>? XpByDay,
        Hearts? Hearts,
        ImmutableDictionary<string, ItemMemory>? Items,
        ImmutableDictionary<string, int>? PartsDone,
        ImmutableDictionary<string, DateTimeOffset>? GoldAt)
    {
        public LearnerProgress ApplyTo(LearnerProgress progress) => new(
            LessonsDone ?? progress.LessonsDone,
            XpByDay ?? progress.XpByDay,
            Hearts ?? progress.Hearts,
            Items ?? progress.Items,
            PartsDone ?? progress.PartsDone,
            GoldAt ?? progress.GoldAt);
    }
}
