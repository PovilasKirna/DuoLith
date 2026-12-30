using System.Collections.Immutable;
using Gandrius.Domain.Course;

namespace Gandrius.Domain.Progress;

/// <param name="IsFirstToday">No other lesson was finished on this day before it.</param>
/// <param name="Streak">Days in a row with a finished lesson, up to and including this one.</param>
public sealed record LessonReward(int Xp, bool IsPerfect, bool IsFirstToday, int Streak);

/// <summary>
/// What a learner has reached. The website has the same rules in web/src/engine/progress.ts, and the tests of both run
/// the cases in test/progress-cases.json.
/// </summary>
/// <param name="LessonsDone">How many times each step was finished. The ones that were skipped aren't in it.</param>
/// <param name="XpByDay">By the learner's own calendar day.</param>
/// <param name="Items">The items the learner has met.</param>
public sealed record LearnerProgress(
    ImmutableDictionary<string, int> LessonsDone,
    ImmutableDictionary<DateOnly, int> XpByDay,
    Hearts Hearts,
    ImmutableDictionary<string, ItemMemory> Items)
{
    private const int LessonXp = 10;
    private const int LessonAgainXp = 5;
    private const int PracticeXp = 10;
    private const int PerfectXp = 5;

    public static LearnerProgress Blank { get; } = new(
        ImmutableDictionary<string, int>.Empty,
        ImmutableDictionary<DateOnly, int>.Empty,
        Hearts.Full,
        ImmutableDictionary<string, ItemMemory>.Empty);

    public int XpOn(DateOnly day) => XpByDay.GetValueOrDefault(day);

    /// <summary>
    /// A step also counts as done when a later one of its topic is: for learners who jump ahead, and for steps that were
    /// added to a topic that they have finished.
    /// </summary>
    public bool IsDone(string lessonId, ReleasedCourse course) =>
        LessonsDone.ContainsKey(lessonId)
        || LessonsAfter(lessonId, course).Any(later => LessonsDone.ContainsKey(later.Id));

    /// <summary>Days in a row with a finished lesson. The streak is safe until today is over.</summary>
    public int StreakOn(DateOnly today)
    {
        var day = XpOn(today) > 0 ? today : today.AddDays(-1);
        var streak = 0;
        while (XpOn(day) > 0)
        {
            streak++;
            day = day.AddDays(-1);
        }

        return streak;
    }

    /// <summary>
    /// Only the first answer in a lesson says how well an item is known. A miss costs a heart every time, but not in
    /// practice.
    /// </summary>
    /// <param name="knownLater">
    /// The items of totals from another browser, if those are from after this answer. Nobody can say in which order things
    /// happened before them, so an old answer changes neither the hearts nor these items.
    /// </param>
    public LearnerProgress After(Answer answer, IReadOnlySet<string>? knownLater = null) => this with
    {
        Hearts = knownLater is not null
            ? Hearts
            : answer.IsRight || answer.IsPractice ? Hearts.CatchUp(answer.At) : Hearts.LoseOne(answer.At),
        Items = answer.IsRepeat || knownLater?.Contains(answer.ItemId) == true
            ? Items
            : Items.SetItem(answer.ItemId, ItemMemory.After(Items.GetValueOrDefault(answer.ItemId), answer)),
    };

    /// <param name="course">Says which steps come after this one.</param>
    /// <param name="keepsHearts">It's from before totals of another browser, which already say how many hearts there are.</param>
    public (LearnerProgress Progress, LessonReward Reward) After(
        FinishedLesson finished, ReleasedCourse course, bool keepsHearts = false)
    {
        var isPerfect = finished.Mistakes == 0;
        var xp = XpFor(finished, course) + (isPerfect ? PerfectXp : 0);
        var xpBefore = XpOn(finished.Day);
        var progress = this with
        {
            LessonsDone = finished.IsPractice
                ? LessonsDone
                : LessonsDone.SetItem(finished.LessonId, LessonsDone.GetValueOrDefault(finished.LessonId) + 1),
            XpByDay = XpByDay.SetItem(finished.Day, xpBefore + xp),
            Hearts = keepsHearts
                ? Hearts
                : finished.IsPractice ? Hearts.WinOne(finished.At) : Hearts.CatchUp(finished.At),
        };
        return (progress, new LessonReward(xp, isPerfect, xpBefore == 0, progress.StreakOn(finished.Day)));
    }

    /// <summary>
    /// The totals of two browsers together. What they came from isn't known, so lessons and XP are added up, each item keeps
    /// the memory that is due later, and the lower number of hearts counts.
    /// </summary>
    /// <param name="now">When the later of the two arrived.</param>
    public LearnerProgress With(LearnerProgress other, DateTimeOffset now)
    {
        var (hearts, otherHearts) = (Hearts.CatchUp(now), other.Hearts.CatchUp(now));
        return new LearnerProgress(
            Add(LessonsDone, other.LessonsDone),
            Add(XpByDay, other.XpByDay),
            otherHearts.Count < hearts.Count ? otherHearts : hearts,
            Items.SetItems(other.Items.Where(
                item => !Items.TryGetValue(item.Key, out var mine) || item.Value.DueAt > mine.DueAt)));

        static ImmutableDictionary<TKey, int> Add<TKey>(
            ImmutableDictionary<TKey, int> one, ImmutableDictionary<TKey, int> two)
            where TKey : notnull =>
            one.SetItems(two.Select(each => KeyValuePair.Create(each.Key, one.GetValueOrDefault(each.Key) + each.Value)));
    }

    private int XpFor(FinishedLesson finished, ReleasedCourse course)
    {
        if (finished.IsPractice)
        {
            return PracticeXp;
        }

        return IsDone(finished.LessonId, course) ? LessonAgainXp : LessonXp;
    }

    private static IEnumerable<Lesson> LessonsAfter(string lessonId, ReleasedCourse course) =>
        // A lesson that has left the course has no topic any more.
        course.FindLesson(lessonId) is { } lesson && course.FindTopic(lesson.TopicId) is { } topic
            ? course.LessonsOf(topic).SkipWhile(other => other.Id != lessonId).Skip(1)
            : [];
}
