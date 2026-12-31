using Gandrius.Domain.Course;

namespace Gandrius.Application.Course;

public interface IReleaseStore
{
    Task<LiveRelease?> FindLiveAsync(CancellationToken cancellationToken);

    Task<Release?> FindAsync(int number, CancellationToken cancellationToken);

    /// <summary>What a release was made from. Null for the oldest ones, from before that was kept.</summary>
    Task<ReleaseSource?> FindSourceAsync(int number, CancellationToken cancellationToken);

    /// <summary>The same as it was stored. It can have lines of a kind that only a later version of the API knows.</summary>
    Task<string?> FindSourceTextAsync(int number, CancellationToken cancellationToken);

    /// <summary>The numbers of the releases that have a source, from the first to the last.</summary>
    Task<IReadOnlyList<int>> ListSourcesAsync(CancellationToken cancellationToken);

    /// <summary>
    /// Makes the panel the place where the course is written, for good. Until then, that is git. Doing it twice changes
    /// nothing.
    /// </summary>
    /// <param name="inGit">Has to be the live version, because from now on git only gets a copy of what changes.</param>
    /// <returns>False when it's another course. Then nothing has changed.</returns>
    Task<bool> EditInPanelAsync(ReleaseSource inGit, CancellationToken cancellationToken);

    /// <summary>The release that was live when the panel became the source of the course. Null while that is still git.</summary>
    Task<int?> FindLastFromGitAsync(CancellationToken cancellationToken);

    /// <summary>The newest first.</summary>
    Task<IReadOnlyList<ReleaseSummary>> ListAsync(CancellationToken cancellationToken);

    /// <summary>
    /// Stores the course under the next number and makes it live, unless the live release already says the same. Nothing is
    /// stored when the draft isn't what this release was made from any more, or when another one is live.
    /// </summary>
    Task<ReleaseResult> ReleaseAsync(NewRelease release, CancellationToken cancellationToken);

    /// <param name="by">Null when a command did it.</param>
    /// <returns>False when there is no such release.</returns>
    Task<bool> MakeLiveAsync(int number, Guid? by, CancellationToken cancellationToken);
}

/// <summary>Which release learners get now.</summary>
public sealed record LiveRelease(int Number, string ContentHash, DateTimeOffset Since);

/// <param name="InsteadOf">The version that was live when it was made. Null for the first release.</param>
/// <param name="Note">What's new in it, for the others in the panel.</param>
/// <param name="By">Null when a command or a deployment made it.</param>
/// <param name="IsFromDraft">False when it's the live version once more, whatever the draft says by now.</param>
public sealed record NewRelease(
    ReleasedCourse Course,
    string ContentHash,
    ReleaseSource Source,
    int? InsteadOf,
    string? Note,
    Guid? By,
    bool IsFromDraft = true);

/// <param name="By">Their name in the panel. Null when their account was erased, or when it wasn't a person.</param>
/// <param name="IsByServer">A command or a deployment made it.</param>
/// <param name="ChangedLines">How many lines were new or different in it. Null for the oldest ones, which didn't count them.</param>
public sealed record ReleaseSummary(
    int Number, DateTimeOffset ReleasedAt, string? By, bool IsByServer, string? Note, int? ChangedLines);
