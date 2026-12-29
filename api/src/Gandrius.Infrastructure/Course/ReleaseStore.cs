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
        select new LiveRelease(release.Number, release.ContentHash)).FirstOrDefaultAsync(cancellationToken);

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

    public Task<ReleaseResult> ReleaseAsync(
        ReleasedCourse course, string contentHash, DateTimeOffset releasedAt, CancellationToken cancellationToken) =>
        database.InLockedTransactionAsync<ReleaseResult>(
            ReleaseLock,
            async cancellation =>
            {
                var live = await FindLiveAsync(cancellation);
                if (live?.ContentHash == contentHash)
                {
                    return new CourseUnchanged(live.Number);
                }

                var last = await database.Releases.MaxAsync(release => (int?)release.Number, cancellation) ?? 0;
                var release = new Release(last + 1, releasedAt, contentHash, course);
                database.Add(release);
                database.Add(new ReleaseActivation(release.Number, releasedAt));
                await database.SaveChangesAsync(cancellation);
                return new CourseReleased(release.Number);
            },
            cancellationToken);

    public Task<bool> MakeLiveAsync(int number, DateTimeOffset at, CancellationToken cancellationToken) =>
        database.InLockedTransactionAsync(
            ReleaseLock,
            async cancellation =>
            {
                if (!await database.Releases.AnyAsync(release => release.Number == number, cancellation))
                {
                    return false;
                }

                database.Add(new ReleaseActivation(number, at));
                await database.SaveChangesAsync(cancellation);
                return true;
            },
            cancellationToken);
}
