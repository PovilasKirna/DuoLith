namespace Gandrius.Application.Course;

/// <summary>Makes the panel the place where the course is written, for good. Until then, that is git.</summary>
public sealed class EditInPanel(IReleaseStore releases, ICourseDraftStore drafts, TimeProvider clock)
{
    /// <param name="inGit">Has to be the live version, because from now on git only gets a copy of what changes.</param>
    /// <returns>False when it's another course. Then nothing has changed.</returns>
    public async Task<bool> ExecuteAsync(ReleaseSource inGit, CancellationToken cancellationToken)
    {
        if (await releases.FindLiveAsync(cancellationToken) is not { } live
            || !inGit.IsSameAs(await releases.FindSourceAsync(live.Number, cancellationToken)))
        {
            return false;
        }

        await drafts.StopImportsAsync(clock.GetUtcNow(), cancellationToken);
        return true;
    }
}
