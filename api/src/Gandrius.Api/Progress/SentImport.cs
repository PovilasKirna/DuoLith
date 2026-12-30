using System.Collections.Immutable;
using System.Diagnostics.CodeAnalysis;
using Gandrius.Application.Progress;
using Gandrius.Domain.Progress;

namespace Gandrius.Api.Progress;

/// <param name="Id">Made by the browser. Sending the same import again changes nothing.</param>
/// <param name="Learner">Whose progress this is. Nothing is saved when the cookie is someone else's by now.</param>
internal sealed record SentImport(Guid Id, SentProgress Progress, Guid? Learner = null)
{
    public bool TryCheck([NotNullWhen(true)] out CheckedImport? import, [NotNullWhen(false)] out string? problem) =>
        CheckedImport.TryCheck(
            Id, Progress.ToLearnerProgress(), Progress.Settings.ToLearnerSettings(), out import, out problem);
}

/// <param name="LessonsDone">How many times, by lesson.</param>
/// <param name="XpByDay">By the learner's calendar day, "2026-12-29".</param>
/// <param name="Items">Every item the learner has met, by its id.</param>
internal sealed record SentProgress(
    int Hearts,
    DateTimeOffset? NextHeartAt,
    IReadOnlyDictionary<string, int> LessonsDone,
    IReadOnlyDictionary<DateOnly, int> XpByDay,
    IReadOnlyDictionary<string, ItemStrength> Items,
    Settings Settings)
{
    public LearnerProgress ToLearnerProgress() => new(
        LessonsDone.ToImmutableDictionary(),
        XpByDay.ToImmutableDictionary(),
        new Hearts(Hearts, NextHeartAt),
        Items.ToImmutableDictionary(item => item.Key, item => new ItemMemory(item.Value.Strength, item.Value.DueAt)));
}
