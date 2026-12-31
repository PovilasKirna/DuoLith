using System.Text.Json.Serialization;
using Gandrius.Application.Progress;
using Gandrius.Domain.Progress;

namespace Gandrius.Api.Progress;

/// <param name="Events">In the order in which they happened, at most 200. Can be empty, to get a new cookie.</param>
/// <param name="GuestKey">32 random bytes in base64url. Only needed without a cookie, or after a 401.</param>
/// <param name="Learner">
/// Whose events these are, as the progress said. Nothing is saved when the cookie is someone else's by now. Doesn't count
/// together with the guest key, which says it too.
/// </param>
internal sealed record SentEvents(IReadOnlyList<SentEvent> Events, string? GuestKey = null, Guid? Learner = null)
{
    // The JSON reader refuses null everywhere but inside a list.
    public IReadOnlyList<ProgressEvent?> ToEvents() => [.. Events.Select(sent => sent?.ToEvent())];
}

/// <param name="Id">Made by the browser. An id that was sent before is skipped.</param>
[JsonPolymorphic(TypeDiscriminatorPropertyName = "kind")]
[JsonDerivedType(typeof(SentAnswer), "answer")]
[JsonDerivedType(typeof(SentPlacementAnswer), "placement")]
[JsonDerivedType(typeof(SentLesson), "lesson")]
[JsonDerivedType(typeof(SentKnown), "known")]
[JsonDerivedType(typeof(SentSettings), "settings")]
internal abstract record SentEvent(Guid Id, DateTimeOffset At)
{
    public abstract ProgressEvent ToEvent();
}

/// <param name="IsRepeat">The item was already answered in this lesson.</param>
/// <param name="Exercise">The kind of exercise. Missing in events from before this was saved.</param>
/// <param name="Given">What the learner answered, at most 200 letters.</param>
/// <param name="LessonId">The step that it was in, or the kind of practice. Missing in events from before this was saved.</param>
/// <param name="CourseVersion">The version on the screen. Missing in events from before this was saved.</param>
internal sealed record SentAnswer(
    Guid Id,
    DateTimeOffset At,
    string ItemId,
    bool IsRight,
    bool IsPractice,
    bool IsRepeat,
    string? Exercise = null,
    string? Given = null,
    string? LessonId = null,
    int? CourseVersion = null) : SentEvent(Id, At)
{
    public override ProgressEvent ToEvent() => new ItemAnswered(
        Id,
        new Answer(ItemId, IsRight, IsPractice, IsRepeat, At),

        // Text without an exercise is refused, not dropped, because this event is never taken again.
        Exercise is null && Given is null ? null : new Attempt(Exercise ?? "", Given),
        LessonId,
        CourseVersion);
}

/// <summary>An answer in the placement test. It changes no progress.</summary>
/// <param name="Exercise">The kind of exercise.</param>
/// <param name="Given">What the learner answered, at most 200 letters.</param>
/// <param name="CourseVersion">The version on the screen. Missing in events from before this was saved.</param>
internal sealed record SentPlacementAnswer(
    Guid Id,
    DateTimeOffset At,
    string ItemId,
    bool IsRight,
    string Exercise,
    string? Given = null,
    int? CourseVersion = null) : SentEvent(Id, At)
{
    public override ProgressEvent ToEvent() =>
        new PlacementAnswered(Id, ItemId, IsRight, new Attempt(Exercise, Given), At, CourseVersion);
}

/// <param name="LessonId">For practice, the kind of practice.</param>
/// <param name="Day">The learner's calendar day when the lesson ended.</param>
/// <param name="Part">Which lesson of the step it was, from 1. Without it, the step is done.</param>
/// <param name="Parts">How many the step had when it was played. Together with the part, or not at all.</param>
/// <param name="IsHard">The hard lesson, or a test. Only the last lesson of a step can be.</param>
internal sealed record SentLesson(
    Guid Id,
    DateTimeOffset At,
    string LessonId,
    bool IsPractice,
    int Mistakes,
    DateOnly Day,
    int? Part = null,
    int? Parts = null,
    bool IsHard = false) : SentEvent(Id, At)
{
    public override ProgressEvent ToEvent() =>
        new LessonFinished(Id, new FinishedLesson(LessonId, IsPractice, Mistakes, At, Day, Part, Parts, IsHard));
}

/// <summary>"I know this" on the page of a word. The word then stays out of practice until the learner misses it.</summary>
/// <param name="IsKnown">False to take it back.</param>
internal sealed record SentKnown(Guid Id, DateTimeOffset At, string ItemId, bool IsKnown) : SentEvent(Id, At)
{
    public override ProgressEvent ToEvent() => new KnownChanged(Id, new KnownChange(ItemId, IsKnown, At));
}

/// <param name="Settings">All of them, also the ones that stayed the same.</param>
internal sealed record SentSettings(Guid Id, DateTimeOffset At, Settings Settings) : SentEvent(Id, At)
{
    public override ProgressEvent ToEvent() => new SettingsChanged(Id, Settings.ToLearnerSettings(), At);
}
