using System.Collections.Immutable;
using Gandrius.Application.Progress;
using Gandrius.Domain.Progress;
using Gandrius.Infrastructure.Database;
using Microsoft.EntityFrameworkCore;

namespace Gandrius.Infrastructure.Progress;

/// <summary>The rows that make up a learner's progress.</summary>
internal sealed record LearnerState(
    Learner Learner,
    Dictionary<string, LessonDone> LessonsDone,
    Dictionary<DateOnly, DailyXp> DailyXp,
    Dictionary<string, StoredMemory> Memories)
{
    public static async Task<LearnerState> LoadAsync(
        Learner learner, GandriusDbContext database, CancellationToken cancellationToken) => new(
        learner,
        await database.LessonsDone.Where(row => row.LearnerId == learner.Id)
            .ToDictionaryAsync(row => row.LessonId, cancellationToken),
        await database.DailyXp.Where(row => row.LearnerId == learner.Id)
            .ToDictionaryAsync(row => row.Day, cancellationToken),
        await database.Memories.Where(row => row.LearnerId == learner.Id)
            .ToDictionaryAsync(row => row.ItemId, cancellationToken));

    public SavedProgress ToSaved() => new(
        new LearnerProgress(
            LessonsDone.ToImmutableDictionary(row => row.Key, row => row.Value.Times),
            DailyXp.ToImmutableDictionary(row => row.Key, row => row.Value.Xp),
            new Hearts(Learner.Hearts, Learner.NextHeartAt),
            Memories.ToImmutableDictionary(
                row => row.Key, row => new ItemMemory(row.Value.Strength, row.Value.DueAt))),
        Learner.Settings,
        Learner.Revision);

    /// <summary>
    /// More events, or another order of them, never take away a lesson, a day or an item. So there are no rows to remove.
    /// EF Core writes the ones that differ.
    /// </summary>
    public void Update(SavedProgress saved, GandriusDbContext database)
    {
        (var progress, Learner.Settings, Learner.Revision) = saved;
        (Learner.Hearts, Learner.NextHeartAt) = progress.Hearts;
        foreach (var (id, times) in progress.LessonsDone)
        {
            RowFor(LessonsDone, id, () => new LessonDone(Learner.Id, id)).Times = times;
        }

        foreach (var (day, xp) in progress.XpByDay)
        {
            RowFor(DailyXp, day, () => new DailyXp(Learner.Id, day)).Xp = xp;
        }

        foreach (var (id, memory) in progress.Items)
        {
            var row = RowFor(Memories, id, () => new StoredMemory(Learner.Id, id));
            (row.Strength, row.DueAt) = memory;
        }

        TRow RowFor<TKey, TRow>(Dictionary<TKey, TRow> rows, TKey key, Func<TRow> create)
            where TKey : notnull
            where TRow : class =>
            rows.TryGetValue(key, out var row) ? row : database.Add(create()).Entity;
    }
}
