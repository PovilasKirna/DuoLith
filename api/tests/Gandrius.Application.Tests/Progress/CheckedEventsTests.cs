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

        Changed(LearnerSettings.Default with { DailyGoal = 0 }),
        Changed(LearnerSettings.Default with { DailyGoal = 1001 }),
        Changed(LearnerSettings.Default with { Start = new StartingPoint("family", 0) }),
        Changed(LearnerSettings.Default with { Start = new StartingPoint("Not an id", 1) }),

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
    [InlineData(0, true)]
    [InlineData(200, true)]
    [InlineData(201, false)]
    public void ABatchHasALimit(int count, bool isAllowed) =>
        Assert.Equal(
            isAllowed,
            CheckedEvents.TryCheck([.. Enumerable.Range(0, count).Select(_ => Answered("w-kava"))], out _, out _));

    private static ItemAnswered Answered(string item, DateTimeOffset? at = null) =>
        new(Guid.NewGuid(), new Answer(item, IsRight: true, IsPractice: false, IsRepeat: false, at ?? Now));

    private static SettingsChanged Changed(LearnerSettings settings) => new(Guid.NewGuid(), settings, Now);

    private static LessonFinished Finished(DateTimeOffset at, DateOnly day, int mistakes = 0) =>
        new(Guid.NewGuid(), new FinishedLesson("maistas-1", IsPractice: false, mistakes, at, day));
}
