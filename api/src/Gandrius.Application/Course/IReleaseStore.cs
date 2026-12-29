using Gandrius.Domain.Course;

namespace Gandrius.Application.Course;

public interface IReleaseStore
{
    Task<LiveRelease?> FindLiveAsync(CancellationToken cancellationToken);

    Task<Release?> FindAsync(int number, CancellationToken cancellationToken);

    /// <summary>
    /// Stores the course under the next number and makes it live, unless the live release already has this content.
    /// </summary>
    Task<ReleaseResult> ReleaseAsync(
        ReleasedCourse course, string contentHash, DateTimeOffset releasedAt, CancellationToken cancellationToken);

    /// <summary>Returns false when there is no such release.</summary>
    Task<bool> MakeLiveAsync(int number, DateTimeOffset at, CancellationToken cancellationToken);
}

/// <summary>Which release learners get now.</summary>
public sealed record LiveRelease(int Number, string ContentHash);
