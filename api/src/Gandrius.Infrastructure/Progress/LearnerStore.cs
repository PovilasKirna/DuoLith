using System.Collections.Immutable;
using System.Data;
using Gandrius.Application.Progress;
using Gandrius.Domain.Course;
using Gandrius.Domain.Progress;
using Gandrius.Infrastructure.Database;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using IReleaseStore = Gandrius.Application.Course.IReleaseStore;

namespace Gandrius.Infrastructure.Progress;

internal sealed class LearnerStore(GandriusDbContext database, IReleaseStore releases) : ILearnerStore
{
    public Task<RememberedLearner?> FindAsync(GuestKey key, CancellationToken cancellationToken) =>
        database.Learners
            .Where(learner => learner.GuestKeyHash == key.Hash)
            .Select(learner => new RememberedLearner(learner.Id, learner.Stamp))
            .SingleOrDefaultAsync(cancellationToken);

    public async Task<RememberedLearner> CreateAsync(GuestKey key, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var learner = new Learner
        {
            Id = Guid.CreateVersion7(now),
            GuestKeyHash = key.Hash,
            Stamp = Guid.NewGuid(),
            CreatedAt = now.ToUniversalTime(),
            LastSeenAt = now.ToUniversalTime(),
            Hearts = Hearts.Full.Count,
            Settings = LearnerSettings.Default,
        };
        database.Add(learner);
        try
        {
            await database.SaveChangesAsync(cancellationToken);
            return new RememberedLearner(learner.Id, learner.Stamp);
        }
        catch (DbUpdateException error)
            when (error.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            // Another request with this key was faster.
            database.ChangeTracker.Clear();
            return await FindAsync(key, cancellationToken) ?? throw new InvalidOperationException("The learner is gone again", error);
        }
    }

    public Task<bool> IsStillValidAsync(RememberedLearner learner, CancellationToken cancellationToken) =>
        database.Learners.AnyAsync(row => row.Id == learner.Id && row.Stamp == learner.Stamp, cancellationToken);

    public Task<int> MarkNotSeenSinceAsync(DateTimeOffset time, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var (limit, at) = (time.ToUniversalTime(), now.ToUniversalTime());
        return database.Learners
            .Where(learner => learner.LastSeenAt < limit && learner.DeletedAt == null)
            .ExecuteUpdateAsync(set => set.SetProperty(learner => learner.DeletedAt, at), cancellationToken);
    }

    public Task NoteVisitAsync(Guid learnerId, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var (visit, yesterday) = (now.ToUniversalTime(), now.ToUniversalTime().AddDays(-1));
        return database.Learners
            .Where(learner => learner.Id == learnerId && learner.LastSeenAt < yesterday)
            .ExecuteUpdateAsync(
                set => set.SetProperty(learner => learner.LastSeenAt, visit)
                    .SetProperty(learner => learner.DeletedAt, (DateTimeOffset?)null),
                cancellationToken);
    }

    public Task<SavedProgress?> FindProgressAsync(Guid learnerId, CancellationToken cancellationToken) =>
        database.InTransactionAsync(
            async cancellation =>
            {
                var learner = await database.Learners.SingleOrDefaultAsync(row => row.Id == learnerId, cancellation);
                return learner is null ? null : (await LoadAsync(learner, cancellation)).ToSaved();
            },
            cancellationToken,

            // Everything as it was at one moment, even when a batch is saved between two queries.
            IsolationLevel.RepeatableRead);

    public Task<SavedProgress?> SaveAsync(Guid learnerId, EventBatch batch, CancellationToken cancellationToken) =>
        database.InTransactionAsync(
            async cancellation =>
            {
                if (await LockAsync(learnerId, cancellation) is not { } learner)
                {
                    return null;
                }

                var known = await FindKnownAsync(learnerId, batch, cancellation);
                var state = await LoadAsync(learner, cancellation);
                var saved = state.ToSaved();
                var added = batch.FindNew(known);

                NoteVisit(learner, batch.ArrivedAt);
                if (added.Count > 0)
                {
                    (saved, var xp) = added[0].At < learner.LastEventAt
                        ? await ReplayAllAsync(learner, added, batch.Release.Course, cancellation)
                        : saved.After(added, _ => batch.Release.Course);
                    AddHistory(learner, added, xp, batch.Release.Number);
                    state.Update(saved, database);
                }

                await database.SaveChangesAsync(cancellation);
                return saved;
            },
            cancellationToken);

    public Task<ImportResult?> ImportAsync(
        Guid learnerId, CheckedImport import, DateTimeOffset now, CancellationToken cancellationToken) =>
        database.InTransactionAsync(
            async cancellation =>
            {
                if (await LockAsync(learnerId, cancellation) is not { } learner)
                {
                    return null;
                }

                NoteVisit(learner, now);
                var state = await LoadAsync(learner, cancellation);
                var saved = state.ToSaved();
                var earlier = await database.Imports.SingleOrDefaultAsync(row => row.LearnerId == learnerId, cancellation);
                var isRefused = earlier is null ? learner.EventCount > 0 : earlier.ImportId != import.Id;
                if (earlier is null && !isRefused)
                {
                    database.Add(StoredImport.From(learnerId, import, now));
                    saved = import.ArrivedAt(now.ToUniversalTime(), learner.Revision + 1);
                    state.Update(saved, database);
                }

                await database.SaveChangesAsync(cancellation);
                return new ImportResult(saved, isRefused);
            },
            cancellationToken);

    /// <summary>Whoever changes the progress of a learner waits here for the one before.</summary>
    private Task<Learner?> LockAsync(Guid learnerId, CancellationToken cancellationToken) =>
        database.Learners
            .FromSql($"SELECT * FROM progress.learners WHERE id = {learnerId} FOR UPDATE")
            .SingleOrDefaultAsync(cancellationToken);

    // The older of two requests can be the last to get here.
    private static void NoteVisit(Learner learner, DateTimeOffset at)
    {
        var visit = at.ToUniversalTime();
        learner.LastSeenAt = visit > learner.LastSeenAt ? visit : learner.LastSeenAt;
        learner.DeletedAt = null;
    }

    private Task<List<Guid>> FindKnownAsync(Guid learnerId, EventBatch batch, CancellationToken cancellationToken)
    {
        var ids = batch.Ids.ToArray();
        return database.Answers
            .Where(answer => answer.LearnerId == learnerId && ids.Contains(answer.EventId))
            .Select(answer => answer.EventId)
            .Concat(database.FinishedLessons
                .Where(lesson => lesson.LearnerId == learnerId && ids.Contains(lesson.EventId))
                .Select(lesson => lesson.EventId))
            .Concat(database.PlacementAnswers
                .Where(answer => answer.LearnerId == learnerId && ids.Contains(answer.EventId))
                .Select(answer => answer.EventId))
            .Concat(database.SettingsChanges
                .Where(change => change.LearnerId == learnerId && ids.Contains(change.EventId))
                .Select(change => change.EventId))
            .ToListAsync(cancellationToken);
    }

    private async Task<LearnerState> LoadAsync(Learner learner, CancellationToken cancellationToken) => new(
        learner,
        await database.LessonsDone.Where(row => row.LearnerId == learner.Id)
            .ToDictionaryAsync(row => row.LessonId, cancellationToken),
        await database.DailyXp.Where(row => row.LearnerId == learner.Id)
            .ToDictionaryAsync(row => row.Day, cancellationToken),
        await database.Memories.Where(row => row.LearnerId == learner.Id)
            .ToDictionaryAsync(row => row.ItemId, cancellationToken));

    /// <summary>For events that happened before one that is already saved. It also corrects the XP of saved lessons.</summary>
    private async Task<ReplayedProgress> ReplayAllAsync(
        Learner learner, IReadOnlyList<ProgressEvent> added, ReleasedCourse live, CancellationToken cancellationToken)
    {
        var history = await History.LoadAsync(learner, database, releases, cancellationToken);
        var replayed = history.Start.After(
            history.Events.Concat(added).InOrder(), lesson => history.CourseOf(lesson.Id, live));
        foreach (var (id, row) in history.Lessons)
        {
            row.Xp = replayed.Xp[id];
        }

        return replayed;
    }

    private void AddHistory(
        Learner learner, IReadOnlyList<ProgressEvent> added, IReadOnlyDictionary<Guid, int> xp, int courseVersion)
    {
        learner.LastEventAt = learner.LastEventAt > added[^1].At ? learner.LastEventAt : added[^1].At;
        foreach (var next in added)
        {
            var position = learner.EventCount++;
            database.Add<object>(next switch
            {
                ItemAnswered { Answer: var answer, Attempt: var attempt } => new StoredAnswer(
                    learner.Id,
                    next.Id,
                    position,
                    answer.ItemId,
                    answer.IsRight,
                    answer.IsPractice,
                    answer.IsRepeat,
                    answer.At,
                    attempt?.Exercise,
                    attempt?.Given),
                PlacementAnswered placement => new StoredPlacementAnswer(
                    learner.Id,
                    next.Id,
                    position,
                    placement.ItemId,
                    placement.IsRight,
                    placement.At,
                    placement.Attempt.Exercise,
                    placement.Attempt.Given),
                LessonFinished { Lesson: var lesson } => new StoredLesson(
                    learner.Id,
                    next.Id,
                    position,
                    lesson.LessonId,
                    lesson.IsPractice,
                    courseVersion,
                    lesson.Mistakes,
                    xp[next.Id],
                    lesson.At,
                    lesson.Day),
                SettingsChanged { Settings: var settings } change => new StoredSettings(
                    learner.Id,
                    next.Id,
                    position,
                    settings.DailyGoal,
                    settings.SoundEffects,
                    settings.Haptics,
                    settings.Start?.Reason,
                    settings.Start?.Level,
                    change.ChangedAt),
                _ => throw new NotSupportedException($"No table for {next.GetType().Name}"),
            });
        }
    }

    /// <summary>The rows that make up a learner's progress.</summary>
    private sealed record LearnerState(
        Learner Learner,
        Dictionary<string, LessonDone> LessonsDone,
        Dictionary<DateOnly, DailyXp> DailyXp,
        Dictionary<string, StoredMemory> Memories)
    {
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
        /// Another order of events changes numbers, but not which lessons, days and items there are. So there are no rows to
        /// remove. EF Core writes the ones that differ.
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
}
