using Gandrius.Domain.Course;

namespace Gandrius.Application.Course;

/// <summary>Keeps the one draft that everybody edits. Changes to found topics and lines are kept by SaveAsync.</summary>
public interface ICourseDraftStore
{
    /// <summary>Reads the whole draft as it was at one moment.</summary>
    Task<CourseDraft> LoadAsync(CancellationToken cancellationToken);

    /// <summary>Makes the draft equal to another one, touching only what differs.</summary>
    Task<DraftChanges> ReplaceAsync(CourseDraft draft, CancellationToken cancellationToken);

    Task<Topic?> FindTopicAsync(string id, CancellationToken cancellationToken);

    Task<Line?> FindLineAsync(string id, CancellationToken cancellationToken);

    /// <summary>The position after the last line of a topic.</summary>
    Task<int> NextLinePositionAsync(string topicId, CancellationToken cancellationToken);

    void Add(Line line);

    void Remove(Line line);

    Task SaveAsync(CancellationToken cancellationToken);
}

/// <summary>How many levels, topics, lines and word lists differed.</summary>
public sealed record DraftChanges(int Added, int Changed, int Removed);
