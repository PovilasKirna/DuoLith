using Gandrius.Application.Course;
using Gandrius.Domain.Course;
using Gandrius.Infrastructure.Database;
using Microsoft.EntityFrameworkCore;

namespace Gandrius.Infrastructure.Course;

internal sealed class ReleaseStore(GandriusDbContext database, ReleaseCache cache) : IReleaseStore
{
    // Any number will do, as long as nothing else in this database locks it.
    private const long ReleaseLock = 7_201_002;

    public Task<LiveRelease?> FindLiveAsync(CancellationToken cancellationToken) => (
        from activation in database.Activations
        join release in database.Releases on activation.ReleaseNumber equals release.Number
        orderby activation.Id descending
        select new LiveRelease(release.Number, release.ContentHash, activation.ActivatedAt)).FirstOrDefaultAsync(cancellationToken);

    public async Task<Release?> FindAsync(int number, CancellationToken cancellationToken)
    {
        if (cache.Find(number) is { } cached)
        {
            return cached;
        }

        var release = await database.Releases.AsNoTracking()
            .SingleOrDefaultAsync(release => release.Number == number, cancellationToken);
        if (release is not null)
        {
            cache.Keep(release);
        }

        return release;
    }

    public async Task<ReleaseSource?> FindSourceAsync(int number, CancellationToken cancellationToken) =>
        (await database.ReleaseSources.AsNoTracking()
            .SingleOrDefaultAsync(row => row.ReleaseNumber == number, cancellationToken))?.Source;

    public async Task<IReadOnlyList<ReleaseSummary>> ListAsync(CancellationToken cancellationToken) =>
        await (
            from release in database.Releases
            let first = database.Activations.Where(row => row.ReleaseNumber == release.Number).OrderBy(row => row.Id).First()
            join each in database.ReleaseSources on release.Number equals each.ReleaseNumber into sources
            from source in sources.DefaultIfEmpty()
            join someone in database.Members on first.ActivatedBy equals someone.LearnerId into members
            from member in members.DefaultIfEmpty()
            orderby release.Number descending
            select new ReleaseSummary(
                release.Number,
                release.ReleasedAt,
                member == null ? null : member.Name,
                first.ActivatedBy == null,
                source == null ? null : source.Note,
                source == null ? null : database.LineChanges.Count(row => row.ReleaseNumber == release.Number)))
            .ToListAsync(cancellationToken);

    public Task<ReleaseResult> ReleaseAsync(NewRelease made, CancellationToken cancellationToken) =>
        database.InLockedTransactionAsync<ReleaseResult>(
            ReleaseLock,
            async cancellation =>
            {
                var live = await FindLiveAsync(cancellation);
                if (live?.ContentHash == made.ContentHash)
                {
                    return new CourseUnchanged(live.Number);
                }

                var last = await database.Releases.MaxAsync(release => (int?)release.Number, cancellation) ?? 0;
                var release = new Release(last + 1, made.At, made.ContentHash, made.Course);
                database.Add(release);
                database.Add(new ReleaseActivation(release.Number, made.At, made.By));
                database.Add(new StoredReleaseSource(release.Number, made.Source, made.Note));
                database.AddRange(ChangedIn(made.Course, (await FindAsync(last, cancellation))?.Course)
                    .Select(id => new StoredLineChange(id, release.Number)));
                await database.SaveChangesAsync(cancellation);
                return new CourseReleased(release.Number);
            },
            cancellationToken);

    public Task<bool> MakeLiveAsync(int number, Guid? by, DateTimeOffset at, CancellationToken cancellationToken) =>
        database.InLockedTransactionAsync(
            ReleaseLock,
            async cancellation =>
            {
                if (!await database.Releases.AnyAsync(release => release.Number == number, cancellation))
                {
                    return false;
                }

                database.Add(new ReleaseActivation(number, at, by));
                await database.SaveChangesAsync(cancellation);
                return true;
            },
            cancellationToken);

    private static IEnumerable<string> ChangedIn(ReleasedCourse course, ReleasedCourse? before) =>
        from line in course.Lines
        where before?.FindLine(line.Id) is not { } old || CourseJson.Write(old.Content) != CourseJson.Write(line.Content)
        select line.Id;
}
