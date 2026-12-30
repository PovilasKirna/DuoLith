using System.Data;
using Gandrius.Application.Course;
using Gandrius.Domain.Course;
using Gandrius.Infrastructure.Database;
using Microsoft.EntityFrameworkCore;

namespace Gandrius.Infrastructure.Course;

internal sealed class CourseDraftStore(GandriusDbContext database) : ICourseDraftStore
{
    // Any number will do, as long as nothing else in this database locks it.
    private const long ReplaceLock = 7_201_001;

    public Task<CourseDraft> LoadAsync(CancellationToken cancellationToken) =>
        database.Database.CreateExecutionStrategy().ExecuteAsync(
            async cancellation =>
            {
                await using var moment =
                    await database.Database.BeginTransactionAsync(IsolationLevel.RepeatableRead, cancellation);
                return await ReadAsync(cancellation);
            },
            cancellationToken);

    public Task<DraftChanges> ReplaceAsync(CourseDraft draft, CancellationToken cancellationToken) =>
        database.InLockedTransactionAsync(ReplaceLock, cancellation => SyncAsync(draft, cancellation), cancellationToken);

    public Task<Topic?> FindTopicAsync(string id, CancellationToken cancellationToken) =>
        database.Topics.SingleOrDefaultAsync(topic => topic.Id == id, cancellationToken);

    public Task<Line?> FindLineAsync(string id, CancellationToken cancellationToken) =>
        database.Lines.SingleOrDefaultAsync(line => line.Id == id, cancellationToken);

    public async Task<int> NextLinePositionAsync(string topicId, CancellationToken cancellationToken) =>
        await database.Lines
            .Where(line => line.TopicId == topicId)
            .MaxAsync(line => (int?)line.Position, cancellationToken) + 1 ?? 0;

    public void Add(Line line) => database.Add(line);

    public void Remove(Line line) => database.Remove(line);

    public Task SaveAsync(CancellationToken cancellationToken) => database.SaveChangesAsync(cancellationToken);

    private async Task<CourseDraft> ReadAsync(CancellationToken cancellationToken)
    {
        var lexicon = await database.Lexicons.AsNoTracking().SingleOrDefaultAsync(cancellationToken);
        return new CourseDraft(
            await database.Levels.AsNoTracking().OrderBy(level => level.Number).ToListAsync(cancellationToken),
            await database.Topics.AsNoTracking()
                .OrderBy(topic => topic.LevelNumber).ThenBy(topic => topic.Position).ThenBy(topic => topic.Id)
                .ToListAsync(cancellationToken),
            await (
                from line in database.Lines.AsNoTracking()
                join topic in database.Topics on line.TopicId equals topic.Id
                orderby topic.LevelNumber, topic.Position, topic.Id, line.Position, line.Id
                select line).ToListAsync(cancellationToken),
            lexicon?.Lexicon ?? CourseLexicon.Empty);
    }

    private async Task<DraftChanges> SyncAsync(CourseDraft draft, CancellationToken cancellationToken)
    {
        await SyncAsync(draft.Levels, level => level.Number, (old, wanted) => old.Rename(wanted.Name), cancellationToken);
        await SyncAsync(
            draft.Topics,
            topic => topic.Id,
            (old, wanted) =>
            {
                old.Move(wanted.LevelNumber, wanted.Position);
                old.Describe(wanted.Description);
                old.ArrangeLessons(wanted.Lessons);
                old.ArrangePractice(wanted.Practice);
            },
            cancellationToken);
        await SyncAsync(
            draft.Lines,
            line => line.Id,
            (old, wanted) =>
            {
                old.Move(wanted.TopicId, wanted.Position);
                old.Rewrite(wanted.Content);
            },
            cancellationToken);
        await SyncAsync(
            [new DraftLexicon(draft.Lexicon)],
            row => row.Id,
            (old, wanted) => old.Lexicon = wanted.Lexicon,
            cancellationToken);

        var states = database.ChangeTracker.Entries().CountBy(entry => entry.State).ToDictionary();
        await database.SaveChangesAsync(cancellationToken);
        return new DraftChanges(
            states.GetValueOrDefault(EntityState.Added),
            states.GetValueOrDefault(EntityState.Modified),
            states.GetValueOrDefault(EntityState.Deleted));
    }

    private async Task SyncAsync<T, TKey>(
        IEnumerable<T> wanted, Func<T, TKey> keyOf, Action<T, T> copy, CancellationToken cancellationToken)
        where T : class
        where TKey : notnull
    {
        var stored = await database.Set<T>().ToDictionaryAsync(keyOf, cancellationToken);
        foreach (var item in wanted)
        {
            if (stored.Remove(keyOf(item), out var old))
            {
                copy(old, item);
            }
            else
            {
                database.Add(item);
            }
        }

        database.RemoveRange(stored.Values);
    }
}
