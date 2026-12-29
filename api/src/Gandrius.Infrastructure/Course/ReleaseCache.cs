using Gandrius.Domain.Course;
using Microsoft.Extensions.Caching.Memory;

namespace Gandrius.Infrastructure.Course;

/// <summary>Keeps the last few releases in memory. They never change, so they never go stale.</summary>
internal sealed class ReleaseCache : IDisposable
{
    private readonly MemoryCache _releases = new(new MemoryCacheOptions { SizeLimit = 4 });

    public Release? Find(int number) => _releases.Get<Release>(number);

    public void Keep(Release release) =>
        _releases.Set(release.Number, release, new MemoryCacheEntryOptions { Size = 1 });

    public void Dispose() => _releases.Dispose();
}
