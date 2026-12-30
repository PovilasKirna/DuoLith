using System.Collections.Immutable;
using System.Data;
using Gandrius.Application.Progress;
using Gandrius.Domain.Progress;
using Gandrius.Infrastructure.Database;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace Gandrius.Infrastructure.Progress;

internal sealed class LearnerStore(GandriusDbContext database) : ILearnerStore
{
    public async Task<Guid> FindOrCreateAsync(GuestKey key, DateTimeOffset now, CancellationToken cancellationToken)
    {
        if (await FindAsync(key, cancellationToken) is { } known)
        {
            return known;
        }

        var learner = new Learner
        {
            Id = Guid.CreateVersion7(now),
            GuestKeyHash = key.Hash,
            CreatedAt = now.ToUniversalTime(),
            LastSeenAt = now.ToUniversalTime(),
            Hearts = Hearts.Full.Count,
        };
        database.Add(learner);
        try
        {
            await database.SaveChangesAsync(cancellationToken);
            return learner.Id;
        }
        catch (DbUpdateException error)
            when (error.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            // Another request with this key was faster.
            database.ChangeTracker.Clear();
            return await FindAsync(key, cancellationToken) ?? throw new InvalidOperationException("The learner is gone again", error);
        }
    }

    public Task<SavedProgress?> FindProgressAsync(Guid learnerId, CancellationToken cancellationToken) =>
        database.InTransactionAsync(
            async cancellation =>
            {
                var learner = await database.Learners.SingleOrDefaultAsync(row => row.Id == learnerId, cancellation);
                return learner is null
                    ? null
                    : new SavedProgress((await LoadAsync(learner, cancellation)).ToProgress(), learner.Revision);
            },
            cancellationToken,

            // Everything as it was at one moment, even when a batch is saved between two queries.
            IsolationLevel.RepeatableRead);

    private Task<Guid?> FindAsync(GuestKey key, CancellationToken cancellationToken) =>
        database.Learners
            .Where(learner => learner.GuestKeyHash == key.Hash)
            .Select(learner => (Guid?)learner.Id)
            .SingleOrDefaultAsync(cancellationToken);

    private async Task<LearnerState> LoadAsync(Learner learner, CancellationToken cancellationToken) => new(
        learner,
        await database.LessonsDone.Where(row => row.LearnerId == learner.Id)
            .ToDictionaryAsync(row => row.LessonId, cancellationToken),
        await database.DailyXp.Where(row => row.LearnerId == learner.Id)
            .ToDictionaryAsync(row => row.Day, cancellationToken),
        await database.Memories.Where(row => row.LearnerId == learner.Id)
            .ToDictionaryAsync(row => row.ItemId, cancellationToken));

    /// <summary>The rows that make up a learner's progress.</summary>
    private sealed record LearnerState(
        Learner Learner,
        Dictionary<string, LessonDone> LessonsDone,
        Dictionary<DateOnly, DailyXp> DailyXp,
        Dictionary<string, StoredMemory> Memories)
    {
        public LearnerProgress ToProgress() => new(
            LessonsDone.ToImmutableDictionary(row => row.Key, row => row.Value.Times),
            DailyXp.ToImmutableDictionary(row => row.Key, row => row.Value.Xp),
            new Hearts(Learner.Hearts, Learner.NextHeartAt),
            Memories.ToImmutableDictionary(row => row.Key, row => new ItemMemory(row.Value.Strength, row.Value.DueAt)));
    }
}
