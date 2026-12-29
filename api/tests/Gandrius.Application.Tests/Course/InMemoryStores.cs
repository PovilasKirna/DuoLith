using Gandrius.Application.Course;
using Gandrius.Domain.Course;

namespace Gandrius.Application.Tests.Course;

internal sealed class InMemoryDraftStore(CourseDraft draft) : ICourseDraftStore
{
    private readonly List<Line> _lines = [.. draft.Lines];

    public CourseDraft Draft { get; private set; } = draft;

    public int Saves { get; private set; }

    public Task<CourseDraft> LoadAsync(CancellationToken cancellationToken) =>
        Task.FromResult(Draft with { Lines = [.. _lines] });

    public Task<DraftChanges> ReplaceAsync(CourseDraft draft, CancellationToken cancellationToken)
    {
        Draft = draft;
        return Task.FromResult(new DraftChanges(draft.Lines.Count, 0, 0));
    }

    public Task<Topic?> FindTopicAsync(string id, CancellationToken cancellationToken) =>
        Task.FromResult(Draft.Topics.SingleOrDefault(topic => topic.Id == id));

    public Task<Line?> FindLineAsync(string id, CancellationToken cancellationToken) =>
        Task.FromResult(_lines.SingleOrDefault(line => line.Id == id));

    public Task<int> NextLinePositionAsync(string topicId, CancellationToken cancellationToken) =>
        Task.FromResult(_lines.Count(line => line.TopicId == topicId));

    public void Add(Line line) => _lines.Add(line);

    public void Remove(Line line) => _lines.Remove(line);

    public Task SaveAsync(CancellationToken cancellationToken)
    {
        Saves++;
        return Task.CompletedTask;
    }
}

internal sealed class InMemoryReleaseStore : IReleaseStore
{
    private readonly List<Release> _releases = [];
    private int? _live;

    public Task<LiveRelease?> FindLiveAsync(CancellationToken cancellationToken) =>
        Task.FromResult(_live is { } number ? new LiveRelease(number, _releases[number - 1].ContentHash) : null);

    public Task<Release?> FindAsync(int number, CancellationToken cancellationToken) =>
        Task.FromResult(_releases.ElementAtOrDefault(number - 1));

    public async Task<ReleaseResult> ReleaseAsync(
        ReleasedCourse course, string contentHash, DateTimeOffset releasedAt, CancellationToken cancellationToken)
    {
        if (await FindLiveAsync(cancellationToken) is { } live && live.ContentHash == contentHash)
        {
            return new CourseUnchanged(live.Number);
        }

        _releases.Add(new Release(_releases.Count + 1, releasedAt, contentHash, course));
        _live = _releases.Count;
        return new CourseReleased(_releases.Count);
    }

    public Task<bool> MakeLiveAsync(int number, DateTimeOffset at, CancellationToken cancellationToken)
    {
        var exists = number > 0 && number <= _releases.Count;
        _live = exists ? number : _live;
        return Task.FromResult(exists);
    }
}
