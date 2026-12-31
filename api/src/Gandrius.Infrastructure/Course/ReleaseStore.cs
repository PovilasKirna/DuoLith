using Gandrius.Application.Course;
using Gandrius.Domain.Course;
using Gandrius.Infrastructure.Database;
using Microsoft.EntityFrameworkCore;

namespace Gandrius.Infrastructure.Course;

internal sealed class ReleaseStore(GandriusDbContext database, ReleaseCache cache, TimeProvider clock) : IReleaseStore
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

    public Task<string?> FindSourceTextAsync(int number, CancellationToken cancellationToken) =>
        database.Database.SqlQuery<string?>(
            $"SELECT content::text AS \"Value\" FROM course.release_sources WHERE release_number = {number}")
            .SingleOrDefaultAsync(cancellationToken);

    public Task<int?> FindLastFromGitAsync(CancellationToken cancellationToken) => (
        from source in database.CourseSources
        where source.Source == CourseSource.Panel
        from activation in database.Activations
        where activation.ActivatedAt <= source.Since
        orderby activation.Id descending
        select (int?)activation.ReleaseNumber).FirstOrDefaultAsync(cancellationToken);

    public async Task<IReadOnlyList<int>> ListSourcesAsync(CancellationToken cancellationToken) =>
        await database.ReleaseSources.Select(row => row.ReleaseNumber).Order().ToListAsync(cancellationToken);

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
            CourseDraftStore.DraftLock,
            async cancellation =>
            {
                await database.LockAsync(ReleaseLock, cancellation);
                var live = await FindLiveAsync(cancellation);
                var liveSource = live is null ? null : await FindSourceAsync(live.Number, cancellation);
                if (live?.ContentHash == made.ContentHash && made.Source.IsSameAs(liveSource))
                {
                    return new CourseUnchanged(live.Number);
                }

                // Someone can have gone back to another version, or changed the draft, since this was made.
                if (live?.Number != made.InsteadOf || (made.IsFromDraft && !await IsDraftAsync()))
                {
                    return new CourseNotAsSeen();
                }

                var last = await database.Releases.MaxAsync(release => (int?)release.Number, cancellation) ?? 0;
                // Asked for now, because this can have waited for someone else. Their time has to be the earlier one.
                var at = clock.GetUtcNow();
                var release = new Release(last + 1, at, made.ContentHash, made.Course);
                database.Add(release);
                database.Add(new ReleaseActivation(release.Number, at, made.By));
                database.Add(new StoredReleaseSource(release.Number, made.Source, made.Note));
                database.AddRange(ChangedIn(made.Course, (await FindAsync(last, cancellation))?.Course)
                    .Select(id => new StoredLineChange(id, release.Number)));
                await database.SaveChangesAsync(cancellation);
                return new CourseReleased(release.Number);

                async Task<bool> IsDraftAsync() => made.Source.IsSameAs(ReleaseSource.Of(ReleaseSource.ForRelease(
                    await CourseDraftStore.ReadAsync(database, cancellation),
                    live is null ? null : await FindAsync(live.Number, cancellation),
                    liveSource)));
            },
            cancellationToken);

    public Task<bool> MakeLiveAsync(int number, Guid? by, CancellationToken cancellationToken) =>
        database.InLockedTransactionAsync(
            ReleaseLock,
            async cancellation =>
            {
                // Whoever asks twice, because the first answer got lost, only goes back once.
                if ((await FindLiveAsync(cancellation))?.Number == number)
                {
                    return true;
                }

                if (!await database.Releases.AnyAsync(release => release.Number == number, cancellation))
                {
                    return false;
                }

                database.Add(new ReleaseActivation(number, clock.GetUtcNow(), by));
                await database.SaveChangesAsync(cancellation);
                return true;
            },
            cancellationToken);

    public Task<bool> EditInPanelAsync(CourseDraft inGit, CancellationToken cancellationToken) =>
        database.InLockedTransactionAsync(
            CourseDraftStore.DraftLock,
            async cancellation =>
            {
                await database.LockAsync(ReleaseLock, cancellation);
                var row = await database.CourseSources.SingleAsync(cancellation);
                if (row.Source == CourseSource.Panel)
                {
                    return true;
                }

                if (await FindLiveAsync(cancellation) is not { } live
                    || await FindSourceAsync(live.Number, cancellation) is not { } source
                    || !ReleaseSource.OfFiles(inGit, source).IsSameAs(source))
                {
                    return false;
                }

                (row.Source, row.Since) = (CourseSource.Panel, clock.GetUtcNow());
                await database.SaveChangesAsync(cancellation);
                return true;
            },
            cancellationToken);

    /// <summary>Lines that are new, different or gone.</summary>
    private static IEnumerable<string> ChangedIn(ReleasedCourse course, ReleasedCourse? before) =>
        from id in course.Lines.Concat(before?.Lines ?? []).Select(line => line.Id).Distinct()
        where TextOf(course, id) != TextOf(before, id)
        select id;

    private static string? TextOf(ReleasedCourse? course, string id) =>
        course?.FindLine(id) is { } line ? CourseJson.Write(line.Content) : null;
}
