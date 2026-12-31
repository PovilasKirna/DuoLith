using System.Text.Json.Serialization;
using Gandrius.Application.Progress;

namespace Gandrius.Api.Progress;

/// <param name="Learner">Whose progress this is. Another learner's has its own revisions.</param>
/// <param name="Revision">Goes up with every change. Ignore a snapshot that is older than the one you have.</param>
/// <param name="Hearts">As they were after the last event. More may have grown back since.</param>
/// <param name="LessonsDone">How many times, by step. One before a finished step of its topic counts as done too.</param>
/// <param name="PartsDone">How many lessons are finished, by step. Only steps that are started and not done.</param>
/// <param name="GoldAt">When a step turned to gold.</param>
/// <param name="XpByDay">By the learner's calendar day, "2026-12-29".</param>
/// <param name="Items">Every item the learner has met, by its id.</param>
internal sealed record ProgressSnapshot(
    Guid Learner,
    int Revision,
    int Hearts,
    DateTimeOffset? NextHeartAt,
    IReadOnlyDictionary<string, int> LessonsDone,
    IReadOnlyDictionary<string, int> PartsDone,
    IReadOnlyDictionary<string, DateTimeOffset> GoldAt,
    IReadOnlyDictionary<DateOnly, int> XpByDay,
    IReadOnlyDictionary<string, ItemStrength> Items,
    Settings Settings);

/// <summary>A struct, so that the JSON reader refuses null for it inside a dictionary too.</summary>
/// <param name="Strength">0 to 5. Up to 9 when a later version wrote it, which counts as 5.</param>
/// <param name="KnownAt">When the learner said that they know it. Missing when they didn't, or missed it since.</param>
[method: JsonConstructor]
internal readonly record struct ItemStrength(
    int Strength,
    DateTimeOffset DueAt,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] DateTimeOffset? KnownAt = null);

/// <param name="Mistakes">At most three, the newest first. Each line is there once.</param>
internal sealed record LastMistakes(IReadOnlyList<SavedMistake> Mistakes);

/// <param name="Exercise">The kind of exercise, as it was sent with the answer.</param>
/// <param name="Given">What the learner typed or picked. For a picture or a meaning, that's the id of its word.</param>
internal sealed record SavedMistake(string ItemId, string Exercise, string Given, DateTimeOffset At);

internal static class ProgressMapping
{
    public static ProgressSnapshot ToSnapshot(this SavedProgress saved, Guid learner) => new(
        learner,
        saved.Revision,
        saved.Progress.Hearts.Count,
        saved.Progress.Hearts.NextAt,
        saved.Progress.LessonsDone,
        saved.Progress.PartsDone,
        saved.Progress.GoldAt,
        saved.Progress.XpByDay,
        saved.Progress.Items.ToDictionary(
            item => item.Key, item => new ItemStrength(item.Value.Strength, item.Value.DueAt, item.Value.KnownAt)),
        saved.Settings.ToResponse());

    private static Settings ToResponse(this LearnerSettings settings) => new(
        settings.DailyGoal,
        settings.SoundEffects,
        settings.Haptics,
        settings.Start is { } start ? new Start(start.Reason, start.Level) : null);
}
