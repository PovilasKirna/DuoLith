namespace Gandrius.Application.Course;

/// <summary>Goes back to an earlier version, or forward again. No release is changed or removed.</summary>
public sealed class MakeReleaseLive(IReleaseStore releases, TimeProvider clock)
{
    /// <summary>Returns false when there is no such release.</summary>
    public Task<bool> ExecuteAsync(int number, CancellationToken cancellationToken) =>
        releases.MakeLiveAsync(number, clock.GetUtcNow(), cancellationToken);
}
