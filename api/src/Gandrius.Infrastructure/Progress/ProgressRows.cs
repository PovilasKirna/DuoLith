using System.Text.Json;
using Gandrius.Application.Progress;
using Gandrius.Domain.Progress;

namespace Gandrius.Infrastructure.Progress;

/* The history: rows are only added. It goes by time. Events can have the same time, so Position says in which order they
   were saved. It counts all events of a learner together.

   When a guest joins an account, their history is copied to its learner. GuestId then says whose it was. */

/// <param name="CourseVersion">The one on their screen, so that it's known which text they answered.</param>
internal sealed record StoredAnswer(
    Guid LearnerId,
    Guid EventId,
    int Position,
    string ItemId,
    bool IsRight,
    bool IsPractice,
    bool IsRepeat,
    DateTimeOffset AnsweredAt,
    string? Exercise,
    string? Given,
    string? LessonId,
    int? CourseVersion,
    Guid? GuestId = null)
{
    /// <summary>Without the attempt, the lesson and the version, because this is for working out progress.</summary>
    public ItemAnswered ToEvent() => new(EventId, new Answer(ItemId, IsRight, IsPractice, IsRepeat, AnsweredAt));
}

/// <summary>Not needed to work out progress, so nothing in the app reads it.</summary>
internal sealed record StoredPlacementAnswer(
    Guid LearnerId,
    Guid EventId,
    int Position,
    string ItemId,
    bool IsRight,
    DateTimeOffset AnsweredAt,
    string Exercise,
    string? Given,
    int? CourseVersion,
    Guid? GuestId = null);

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
    DateOnly Day,
    int? Part,
    int? Parts,
    bool IsHard,
    Guid? GuestId = null)
{
    /// <summary>An event that arrives late can change it, because the first time that a lesson is finished earns more.</summary>
    public int Xp { get; set; } = Xp;

    public LessonFinished ToEvent() => new(
        EventId, new FinishedLesson(LessonId, IsPractice, Mistakes, FinishedAt, Day, Part, Parts, IsHard));
}

/// <summary>"I know this", or taking it back.</summary>
internal sealed record StoredKnownChange(
    Guid LearnerId,
    Guid EventId,
    int Position,
    string ItemId,
    bool IsKnown,
    DateTimeOffset ChangedAt,
    Guid? GuestId = null)
{
    public KnownChanged ToEvent() => new(EventId, new KnownChange(ItemId, IsKnown, ChangedAt));
}

internal sealed record StoredSettings(
    Guid LearnerId,
    Guid EventId,
    int Position,
    int DailyGoal,
    bool SoundEffects,
    bool Haptics,
    string? LearningReason,
    int? StartLevel,
    DateTimeOffset ChangedAt)
{
    public SettingsChanged ToEvent() => new(
        EventId,
        new LearnerSettings(DailyGoal, SoundEffects, Haptics, StartingPoint.From(LearningReason, StartLevel)),
        ChangedAt);
}

/// <param name="Progress">What the browser sent, before anything in it was corrected, as JSON.</param>
internal sealed record StoredImport(
    Guid LearnerId, Guid ImportId, string Progress, DateTimeOffset ImportedAt, Guid? GuestId = null)
{
    public static StoredImport From(Guid learnerId, CheckedImport import, DateTimeOffset at) => new(
        learnerId,
        import.Id,
        JsonSerializer.Serialize(new Contents(import.Progress, import.Settings), JsonSerializerOptions.Web),
        at.ToUniversalTime());

    /// <summary>What the learner started with.</summary>
    public SavedProgress ToSaved(int revision)
    {
        var (progress, settings) = JsonSerializer.Deserialize<Contents>(Progress, JsonSerializerOptions.Web)
            ?? throw new InvalidOperationException($"Import {ImportId} is empty");
        return CheckedImport.TryCheck(ImportId, progress, settings, out var import, out var problem)
            ? import.ArrivedAt(ImportedAt, revision)
            : throw new InvalidOperationException($"Import {ImportId} has {problem}");
    }

    private sealed record Contents(LearnerProgress Progress, LearnerSettings Settings);
}

/* The state, which follows from the import, if there is one, and then the history. */

internal sealed class StoredMemory(Guid learnerId, string itemId)
{
    public Guid LearnerId { get; } = learnerId;

    public string ItemId { get; } = itemId;

    public int Strength { get; set; }

    public DateTimeOffset DueAt { get; set; }

    public DateTimeOffset? KnownAt { get; set; }

    public ItemMemory ToMemory() => new(Strength, DueAt, KnownAt);
}

internal sealed class LessonDone(Guid learnerId, string lessonId)
{
    public Guid LearnerId { get; } = learnerId;

    public string LessonId { get; } = lessonId;

    public int Times { get; set; }

    public DateTimeOffset? GoldAt { get; set; }
}

/// <summary>
/// A step that is started and not done. It has its own table, so that nothing takes it for a finished one.
/// </summary>
internal sealed class StepParts(Guid learnerId, string lessonId)
{
    public Guid LearnerId { get; } = learnerId;

    public string LessonId { get; } = lessonId;

    public int Finished { get; set; }
}

internal sealed class DailyXp(Guid learnerId, DateOnly day)
{
    public Guid LearnerId { get; } = learnerId;

    public DateOnly Day { get; } = day;

    public int Xp { get; set; }
}
