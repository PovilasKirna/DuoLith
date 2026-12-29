using Gandrius.Application.Course;
using Gandrius.Domain.Course;
using Gandrius.Infrastructure.Database;
using Microsoft.EntityFrameworkCore;

namespace Gandrius.Infrastructure.Course;

internal sealed class ReleaseStore(GandriusDbContext database, ReleaseCache cache) : IReleaseStore
{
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

    public async Task<int> AddLiveAsync(
        ReleasedCourse course, string contentHash, DateTimeOffset releasedAt, CancellationToken cancellationToken)
    {
        // Two releases at the same moment want the same number. The primary key lets only one of them through.
        var last = await database.Releases.MaxAsync(release => (int?)release.Number, cancellationToken) ?? 0;
        var release = new Release(last + 1, releasedAt, contentHash, course);
        database.Add(release);
        database.Add(new ReleaseActivation(release.Number, releasedAt));
        await database.SaveChangesAsync(cancellationToken);
        return release.Number;
    }

    public async Task<bool> MakeLiveAsync(int number, DateTimeOffset at, CancellationToken cancellationToken)
    {
        if (!await database.Releases.AnyAsync(release => release.Number == number, cancellationToken))
        {
            return false;
        }

        database.Add(new ReleaseActivation(number, at));
        await database.SaveChangesAsync(cancellationToken);
        return true;
    }
}
