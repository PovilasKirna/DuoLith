namespace Gandrius.Infrastructure.Progress;

/* The history: rows are only added. Events can have the same time, so Position says in which order they were applied. It
   counts all events of a learner together. */

internal sealed record StoredAnswer(
    Guid LearnerId,
    Guid EventId,
    int Position,
    string ItemId,
    bool IsRight,
    bool IsPractice,
    bool IsRepeat,
    DateTimeOffset AnsweredAt);

internal sealed record StoredLesson(
    Guid LearnerId,
    Guid EventId,
    int Position,
    string LessonId,
    bool IsPractice,
    int CourseVersion,
    int Mistakes,
    int Xp,
    DateTimeOffset FinishedAt,
    DateOnly Day);

internal sealed record StoredSettings(
    Guid LearnerId,
    Guid EventId,
    int Position,
    int DailyGoal,
    bool SoundEffects,
    bool Haptics,
    string? LearningReason,
    int? StartLevel,
    DateTimeOffset ChangedAt);

/// <param name="Progress">What the browser sent, before anything in it was corrected, as JSON.</param>
internal sealed record StoredImport(Guid LearnerId, Guid ImportId, string Progress, DateTimeOffset ImportedAt);

/* The state, which follows from the import, if there is one, and then the history. */

internal sealed class StoredMemory(Guid learnerId, string itemId)
{
    public Guid LearnerId { get; } = learnerId;

    public string ItemId { get; } = itemId;

    public int Strength { get; set; }

    public DateTimeOffset DueAt { get; set; }
}

internal sealed class LessonDone(Guid learnerId, string lessonId)
{
    public Guid LearnerId { get; } = learnerId;

    public string LessonId { get; } = lessonId;

    public int Times { get; set; }
}

internal sealed class DailyXp(Guid learnerId, DateOnly day)
{
    public Guid LearnerId { get; } = learnerId;

    public DateOnly Day { get; } = day;

    public int Xp { get; set; }
}
