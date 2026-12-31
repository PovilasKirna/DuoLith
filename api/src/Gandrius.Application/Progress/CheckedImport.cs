using System.Collections.Immutable;
using System.Diagnostics.CodeAnalysis;
using Gandrius.Domain.Course;
using Gandrius.Domain.Progress;

namespace Gandrius.Application.Progress;

/// <summary>Progress that a browser saved before the API kept it. It has totals only, not what they came from.</summary>
public sealed class CheckedImport
{
    // Far more than the course has, and than there have been days.
    private const int MaxEntries = 5000;
    private const int MaxCount = 1_000_000;

    private CheckedImport(Guid id, LearnerProgress progress, LearnerSettings settings) =>
        (Id, Progress, Settings) = (id, progress, settings);

    /// <summary>Made by the browser, so that an import that arrives twice counts once.</summary>
    public Guid Id { get; }

    /// <summary>As the browser had it.</summary>
    public LearnerProgress Progress { get; }

    public LearnerSettings Settings { get; }

    /// <param name="problem">For a developer: learners can't do anything about it.</param>
    public static bool TryCheck(
        Guid id,
        LearnerProgress progress,
        LearnerSettings settings,
        [NotNullWhen(true)] out CheckedImport? import,
        [NotNullWhen(false)] out string? problem)
    {
        problem = id == Guid.Empty ? "no id" : FindProblem(progress) ?? settings.FindProblem();
        import = problem is null ? new CheckedImport(id, progress, settings) : null;
        return problem is null;
    }

    /// <summary>
    /// What the learner starts with. A browser whose clock was ahead has days that haven't come yet, which would give a
    /// streak later for nothing, and reviews that are further away than any can be. The times become UTC, the only kind
    /// that the database takes.
    /// </summary>
    public SavedProgress ArrivedAt(DateTimeOffset arrival, int revision)
    {
        var lastDay = DateOnly.FromDateTime(arrival.UtcDateTime.AddHours(14)); // Nowhere on earth is it later.
        var lastReview = ItemMemory.LatestDue(arrival);
        var hearts = Progress.Hearts.CatchUp(arrival);
        var progress = Progress with
        {
            XpByDay = Progress.XpByDay.Where(xp => xp.Key <= lastDay).ToImmutableDictionary(),
            Hearts = hearts with { NextAt = hearts.NextAt?.ToUniversalTime() },
            Items = Progress.Items.ToImmutableDictionary(
                item => item.Key,
                item => item.Value with
                {
                    DueAt = Earlier(item.Value.DueAt, lastReview).ToUniversalTime(),
                    KnownAt = item.Value.KnownAt is { } knownAt ? Earlier(knownAt, arrival).ToUniversalTime() : null,
                }),
            PartsDone = Progress.PartsDone.RemoveRange(Progress.LessonsDone.Keys),
            GoldAt = Progress.GoldAt.Where(step => Progress.LessonsDone.ContainsKey(step.Key))
                .ToImmutableDictionary(step => step.Key, step => Earlier(step.Value, arrival).ToUniversalTime()),
        };
        return new SavedProgress(progress, Settings, revision);

        static DateTimeOffset Earlier(DateTimeOffset one, DateTimeOffset other) => one < other ? one : other;
    }

    private static string? FindProblem(LearnerProgress progress)
    {
        var (lessons, days, hearts, items) =
            (progress.LessonsDone, progress.XpByDay, progress.Hearts, progress.Items);
        var (parts, gold) = (progress.PartsDone, progress.GoldAt);
        if (new[] { lessons.Count, days.Count, items.Count, parts.Count, gold.Count }.Max() > MaxEntries)
        {
            return $"more than {MaxEntries} lessons, days or items";
        }

        if (lessons.Keys.Concat(items.Keys).Concat(parts.Keys).Concat(gold.Keys)
                .FirstOrDefault(id => !CourseId.IsValid(id)) is { } bad)
        {
            return $"“{bad}” is not an id of an item or a lesson";
        }

        if (lessons.Values.Concat(days.Values).Any(count => count is < 1 or > MaxCount))
        {
            return "an impossible number of lessons or XP";
        }

        if (parts.Values.Any(count => count is < 1 or > LessonFinished.MaxParts))
        {
            return "an impossible number of lessons of a step";
        }

        return hearts.Count < 0 || hearts.Count > Hearts.Full.Count || items.Values.Any(item => !item.IsPossible)
            ? "an impossible number of hearts or strength of an item"
            : null;
    }
}
