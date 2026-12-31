using Gandrius.Application.Course;
using Gandrius.Domain.Course;

namespace Gandrius.Application.Tests.Course;

internal sealed class InMemoryDraftStore(CourseDraft draft) : ICourseDraftStore
{
    public CourseDraft Draft { get; private set; } = draft;

    public Task<CourseDraft> LoadAsync(CancellationToken cancellationToken) => Task.FromResult(Draft);

    public bool IsEditedInPanel { get; private set; }

    public Task<DraftChanges?> ReplaceAsync(CourseDraft draft, CancellationToken cancellationToken)
    {
        if (IsEditedInPanel)
        {
            return Task.FromResult<DraftChanges?>(null);
        }

        Draft = draft;
        return Task.FromResult<DraftChanges?>(new DraftChanges(draft.Lines.Count, 0, 0));
    }

    public Task StopImportsAsync(DateTimeOffset at, CancellationToken cancellationToken)
    {
        IsEditedInPanel = true;
        return Task.CompletedTask;
    }
}

internal sealed class InMemoryReleaseStore : IReleaseStore
{
    private readonly List<Release> _releases = [];
    private readonly List<ReleaseSource> _sources = [];
    private int? _live;

    public Task<LiveRelease?> FindLiveAsync(CancellationToken cancellationToken) => Task.FromResult(
        _live is { } number ? new LiveRelease(number, _releases[number - 1].ContentHash, _releases[number - 1].ReleasedAt) : null);

    public Task<Release?> FindAsync(int number, CancellationToken cancellationToken) =>
        Task.FromResult(_releases.ElementAtOrDefault(number - 1));

    public Task<ReleaseSource?> FindSourceAsync(int number, CancellationToken cancellationToken) =>
        Task.FromResult(_sources.ElementAtOrDefault(number - 1));

    public Task<string?> FindSourceTextAsync(int number, CancellationToken cancellationToken) =>
        throw new NotSupportedException();

    public Task<int?> FindLastFromGitAsync(CancellationToken cancellationToken) => throw new NotSupportedException();

    public Task<IReadOnlyList<int>> ListSourcesAsync(CancellationToken cancellationToken) =>
        throw new NotSupportedException();

    public Task<IReadOnlyList<ReleaseSummary>> ListAsync(CancellationToken cancellationToken) =>
        throw new NotSupportedException();

    public async Task<ReleaseResult> ReleaseAsync(NewRelease release, CancellationToken cancellationToken)
    {
        if (await FindLiveAsync(cancellationToken) is { } live && live.ContentHash == release.ContentHash
            && release.Source.IsSameAs(await FindSourceAsync(live.Number, cancellationToken)))
        {
            return new CourseUnchanged(live.Number);
        }

        _releases.Add(new Release(_releases.Count + 1, DateTimeOffset.UnixEpoch, release.ContentHash, release.Course));
        _sources.Add(release.Source);
        _live = _releases.Count;
        return new CourseReleased(_releases.Count);
    }

    public Task<bool> MakeLiveAsync(int number, Guid? by, CancellationToken cancellationToken)
    {
        var exists = number > 0 && number <= _releases.Count;
        _live = exists ? number : _live;
        return Task.FromResult(exists);
    }
}
