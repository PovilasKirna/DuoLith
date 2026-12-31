using System.Collections.Immutable;
using Gandrius.Domain.Course;

namespace Gandrius.Domain.Progress;

/// <param name="IsFirstToday">No other lesson was finished on this day before it.</param>
/// <param name="Streak">Days in a row with a finished lesson, up to and including this one.</param>
/// <param name="TurnedGold">The step wasn't gold before.</param>
/// <param name="FinishedStep">The step wasn't done before.</param>
public sealed record LessonReward(
    int Xp, bool IsPerfect, bool IsFirstToday, int Streak, bool TurnedGold = false, bool FinishedStep = false);

/// <summary>
/// What a learner has reached. The website has the same rules in web/src/engine/progress.ts, and the tests of both run
/// the cases in test/progress-cases.json.
/// </summary>
/// <param name="LessonsDone">How many times each step was finished. The ones that were skipped aren't in it.</param>
/// <param name="XpByDay">By the learner's own calendar day.</param>
/// <param name="Items">The items the learner has met.</param>
/// <param name="PartsDone">How many lessons of a step are finished, while it isn't done.</param>
/// <param name="GoldAt">When a step first turned to gold. It stays, and only a finished step has it.</param>
public sealed record LearnerProgress(
    ImmutableDictionary<string, int> LessonsDone,
    ImmutableDictionary<DateOnly, int> XpByDay,
    Hearts Hearts,
    ImmutableDictionary<string, ItemMemory> Items,
    ImmutableDictionary<string, int>? PartsDone = null,
    ImmutableDictionary<string, DateTimeOffset>? GoldAt = null)
{
    private const int LessonXp = 10;
    private const int LessonAgainXp = 5;
    private const int HardLessonXp = 20;
    private const int PracticeXp = 10;
    private const int PerfectXp = 5;

    public static LearnerProgress Blank { get; } = new(
        ImmutableDictionary<string, int>.Empty,
        ImmutableDictionary<DateOnly, int>.Empty,
        Hearts.Full,
        ImmutableDictionary<string, ItemMemory>.Empty);

    // Imports that were saved before there was gold don't have these two.
    public ImmutableDictionary<string, int> PartsDone { get; init; } =
        PartsDone ?? ImmutableDictionary<string, int>.Empty;

    public ImmutableDictionary<string, DateTimeOffset> GoldAt { get; init; } =
        GoldAt ?? ImmutableDictionary<string, DateTimeOffset>.Empty;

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
    /// Only the first answer in a lesson says how well an item is known, but any miss shows that a word they said they know
    /// has to come back. A miss costs a heart every time, but not in practice.
    /// </summary>
    /// <param name="knownLater">
    /// The items of totals from another browser, if those are from after this answer. Nobody can say in which order things
    /// happened before them, so an old answer changes neither the hearts nor how strong these items are.
    /// </param>
    public LearnerProgress After(Answer answer, IReadOnlySet<string>? knownLater = null) => this with
    {
        Hearts = knownLater is not null
            ? Hearts
            : answer.IsRight || answer.IsPractice ? Hearts.CatchUp(answer.At) : Hearts.LoseOne(answer.At),
        Items = ItemsAfter(answer, knownLater),
    };

    private ImmutableDictionary<string, ItemMemory> ItemsAfter(Answer answer, IReadOnlySet<string>? knownLater)
    {
        var before = Items.GetValueOrDefault(answer.ItemId);
        if (!answer.IsRepeat && knownLater?.Contains(answer.ItemId) != true)
        {
            return Items.SetItem(answer.ItemId, ItemMemory.After(before, answer));
        }

        return answer.IsRight || before is null || IsNewer(before.KnownAt, answer.At, answer.ItemId, knownLater)
            ? Items
            : Items.SetItem(answer.ItemId, before with { KnownAt = null });
    }

    /// <summary>
    /// Only the page of a word says it, so an item that the learner hasn't met stays unknown.
    /// </summary>
    /// <param name="knownLater">The items of totals from another browser, if those are from after this change.</param>
    public LearnerProgress After(KnownChange change, IReadOnlySet<string>? knownLater = null) =>
        !Items.TryGetValue(change.ItemId, out var memory) || IsNewer(memory.KnownAt, change.At, change.ItemId, knownLater)
            ? this
            : this with { Items = Items.SetItem(change.ItemId, memory with { KnownAt = change.IsKnown ? change.At : null }) };

    /// <summary>
    /// Only a mark from another browser can be newer than what comes next. In one browser the order is clear, and a clock
    /// that was put right can make the next thing look older.
    /// </summary>
    private static bool IsNewer(
        DateTimeOffset? knownAt, DateTimeOffset at, string itemId, IReadOnlySet<string>? knownLater) =>
        knownAt > at && knownLater?.Contains(itemId) == true;

    /// <param name="course">Says which steps come after this one.</param>
    /// <param name="keepsHearts">It's from before totals of another browser, which already say how many hearts there are.</param>
    public (LearnerProgress Progress, LessonReward Reward) After(
        FinishedLesson finished, ReleasedCourse course, bool keepsHearts = false)
    {
        var id = finished.LessonId;
        var isPerfect = finished.Mistakes == 0;
        var wasDone = IsDone(id, course);

        // An older lesson can arrive after another browser's gold. It was still for gold then.
        var wasGold = GoldAt.TryGetValue(id, out var goldAt) && goldAt <= finished.At;
        var isForGold = finished.CanTurnGold && !wasGold;
        var turnsGold = isForGold && isPerfect;
        var baseXp = finished.IsPractice ? PracticeXp
            : isForGold ? HardLessonXp
            : wasDone ? LessonAgainXp
            : LessonXp;
        var xp = baseXp + (isPerfect ? PerfectXp : 0);
        var xpBefore = XpOn(finished.Day);
        var progress = this with
        {
            LessonsDone = finished.FinishesStep
                ? LessonsDone.SetItem(id, LessonsDone.GetValueOrDefault(id) + 1)
                : LessonsDone,
            PartsDone = finished.FinishesStep
                ? PartsDone.Remove(id)
                : finished.Part is { } part && !wasDone
                    ? PartsDone.SetItem(id, Math.Max(PartsDone.GetValueOrDefault(id), part))
                    : PartsDone,
            GoldAt = turnsGold ? GoldAt.SetItem(id, finished.At) : GoldAt,
            XpByDay = XpByDay.SetItem(finished.Day, xpBefore + xp),
            Hearts = keepsHearts
                ? Hearts
                : finished.IsPractice ? Hearts.WinOne(finished.At) : Hearts.CatchUp(finished.At),
        };
        return (progress, new LessonReward(
            xp,
            isPerfect,
            xpBefore == 0,
            progress.StreakOn(finished.Day),
            turnsGold,
            FinishedStep: finished.FinishesStep && !wasDone));
    }

    /// <summary>
    /// The totals of two browsers together. What they came from isn't known, so lessons and XP are added up, each item keeps
    /// the memory that is due later, and the lower number of hearts counts. A step is as far as in the browser where it's
    /// further, and gold from when it first was.
    /// </summary>
    /// <param name="now">When the later of the two arrived.</param>
    public LearnerProgress With(LearnerProgress other, DateTimeOffset now)
    {
        var (hearts, otherHearts) = (Hearts.CatchUp(now), other.Hearts.CatchUp(now));
        var lessonsDone = Add(LessonsDone, other.LessonsDone);
        return new LearnerProgress(
            lessonsDone,
            Add(XpByDay, other.XpByDay),
            otherHearts.Count < hearts.Count ? otherHearts : hearts,
            Items.SetItems(other.Items.Select(item => KeyValuePair.Create(
                item.Key, Items.TryGetValue(item.Key, out var mine) ? mine.With(item.Value) : item.Value))),
            PartsDone.SetItems(other.PartsDone.Where(step => step.Value > PartsDone.GetValueOrDefault(step.Key)))
                .RemoveRange(lessonsDone.Keys),
            GoldAt.SetItems(other.GoldAt.Where(
                step => !GoldAt.TryGetValue(step.Key, out var mine) || step.Value < mine)));

        static ImmutableDictionary<TKey, int> Add<TKey>(
            ImmutableDictionary<TKey, int> one, ImmutableDictionary<TKey, int> two)
            where TKey : notnull =>
            one.SetItems(two.Select(each => KeyValuePair.Create(each.Key, one.GetValueOrDefault(each.Key) + each.Value)));
    }

    private static IEnumerable<Lesson> LessonsAfter(string lessonId, ReleasedCourse course) =>
        // A lesson that has left the course has no topic any more.
        course.FindLesson(lessonId) is { } lesson && course.FindTopic(lesson.TopicId) is { } topic
            ? course.LessonsOf(topic).SkipWhile(other => other.Id != lessonId).Skip(1)
            : [];
}
