using System.Globalization;
using Gandrius.Application.Progress;
using Gandrius.Domain.Progress;

namespace Gandrius.Application.Tests.Progress;

public sealed class CheckedEventsTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 29, 18, 30, 0, TimeSpan.Zero);
    private static readonly DateOnly Today = new(2026, 12, 29);

    public static TheoryData<ProgressEvent> Bad =>
    [
        Answered(""),
        Answered("w-\0"),
        Answered(new string('a', 101)),
        Answered("w-kava", DateTimeOffset.MinValue),
        Finished(Now, Today, mistakes: -1),
        Finished(Now, Today.AddDays(-2)),
        Finished(Now, Today.AddDays(2)),
        Played(0, 3),
        Played(4, 3),
        Played(1, 101),
        Played(1, null),
        Played(null, 3),
        Played(2, 3, isHard: true),
        Played(1, 1, isPractice: true),
        Answered("w-kava") with { LessonId = "Not an id" },
        Answered("w-kava") with { CourseVersion = 0 },

        Changed(LearnerSettings.Default with { DailyGoal = 0 }),
        Changed(LearnerSettings.Default with { DailyGoal = 1001 }),
        Changed(LearnerSettings.Default with { Start = new StartingPoint("family", 0) }),
        Changed(LearnerSettings.Default with { Start = new StartingPoint("Not an id", 1) }),

        Tried("Not a name", "kava"),
        Tried("typing", new string('a', 201)),
        Tried("typing", "ka\0va"),
        Tried("typing", "ka\ud83dva"),
        Placed("", "typing"),
        Placed("w-kava", ""),
        Placed("w-kava", "typing") with { CourseVersion = 0 },

        // A time in the future doesn't excuse a day that never fitted it.
        Finished(Now.AddDays(30), Today),
    ];

    [Theory]
    [MemberData(nameof(Bad))]
    public void OneBadEventRefusesThemAll(ProgressEvent bad)
    {
        Assert.False(CheckedEvents.TryCheck([Answered("w-kava"), bad], out _, out var problem));
        Assert.Contains(bad.Id.ToString(), problem);
    }

    [Theory]
    [InlineData(1, 3, false)]
    [InlineData(3, 3, true)]
    [InlineData(null, null, false)]
    [InlineData(null, null, true)]
    public void ALessonCanSayWhichOneOfItsStepItWas(int? part, int? parts, bool isHard) =>
        Assert.True(CheckedEvents.TryCheck([Played(part, parts, isHard)], out _, out _));

    // From 12 hours behind UTC to 14 ahead.
    [Theory]
    [InlineData("2026-12-29T11:59:59Z", -1, true)]
    [InlineData("2026-12-29T12:00:00Z", -1, false)]
    [InlineData("2026-12-29T09:59:59Z", 1, false)]
    [InlineData("2026-12-29T10:00:00Z", 1, true)]
    [InlineData("9999-12-31T23:59:59Z", 0, false)]
    public void TheDayHasToBeThatDaySomewhere(string at, int daysFromToday, bool isAllowed) =>
        Assert.Equal(
            isAllowed,
            CheckedEvents.TryCheck(
                [Finished(DateTimeOffset.Parse(at, CultureInfo.InvariantCulture), Today.AddDays(daysFromToday))], out _, out _));

    [Theory]
    [InlineData("tap-hear", "Laba diena, „žąsie“! 🦢")]
    [InlineData("an-exercise-from-next-year", "")]
    [InlineData("typing", "ka\ufffdva")]
    [InlineData("match", null)]
    public void WhatALearnerAnsweredCanBeAnyText(string exercise, string? given) =>
        Assert.True(CheckedEvents.TryCheck(
            [Answered("w-kava") with { Attempt = new Attempt(exercise, given) }], out _, out _));

    [Fact]
    public void AnEventThatIsMissingOrHasNoIdIsNamedByItsPlace()
    {
        foreach (var bad in new[] { null, Answered("w-suo") with { Id = Guid.Empty } })
        {
            Assert.False(CheckedEvents.TryCheck([Answered("w-kava"), bad], out _, out var problem));
            Assert.Equal("event 2 is missing, or its id is", problem);
        }
    }

    [Theory]
    [InlineData(0, true)]
    [InlineData(200, true)]
    [InlineData(201, false)]
    public void ABatchHasALimit(int count, bool isAllowed) =>
        Assert.Equal(
            isAllowed,
            CheckedEvents.TryCheck([.. Enumerable.Range(0, count).Select(_ => Answered("w-kava"))], out _, out _));

    private static ItemAnswered Answered(string item, DateTimeOffset? at = null) =>
        new(Guid.NewGuid(), new Answer(item, IsRight: true, IsPractice: false, IsRepeat: false, at ?? Now));

    private static ItemAnswered Tried(string exercise, string given) =>
        Answered("w-kava") with { Attempt = new Attempt(exercise, given) };

    private static PlacementAnswered Placed(string item, string exercise) =>
        new(Guid.NewGuid(), item, IsRight: true, new Attempt(exercise, "kava"), Now);

    private static SettingsChanged Changed(LearnerSettings settings) => new(Guid.NewGuid(), settings, Now);

    private static LessonFinished Played(int? part, int? parts, bool isHard = false, bool isPractice = false) => new(
        Guid.NewGuid(), new FinishedLesson("maistas-1", isPractice, 0, Now, Today, part, parts, isHard));

    private static LessonFinished Finished(DateTimeOffset at, DateOnly day, int mistakes = 0) =>
        new(Guid.NewGuid(), new FinishedLesson("maistas-1", IsPractice: false, mistakes, at, day));
}
