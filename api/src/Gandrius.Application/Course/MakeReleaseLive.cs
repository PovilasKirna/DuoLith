namespace Gandrius.Application.Course;

/// <summary>Goes back to an earlier version, or forward again. No release is changed or removed.</summary>
public sealed class MakeReleaseLive(IReleaseStore releases, TimeProvider clock)
{
    /// <param name="by">Null when a command does it.</param>
    /// <returns>False when there is no such release.</returns>
    public Task<bool> ExecuteAsync(int number, Guid? by, CancellationToken cancellationToken) =>
        releases.MakeLiveAsync(number, by, clock.GetUtcNow(), cancellationToken);
}
