using Gandrius.Domain.Course;

namespace Gandrius.Application.Course;

/// <summary>Keeps the one draft that everybody edits.</summary>
public interface ICourseDraftStore
{
    /// <summary>Reads the whole draft as it was at one moment.</summary>
    Task<CourseDraft> LoadAsync(CancellationToken cancellationToken);

    /// <summary>Makes the draft equal to another one, touching only what differs.</summary>
    /// <returns>Null when it's edited in the panel, because then this would wipe out every correction.</returns>
    Task<DraftChanges?> ReplaceAsync(CourseDraft draft, CancellationToken cancellationToken);

    /// <summary>From now on, the draft is only edited in the panel. Doing it twice changes nothing.</summary>
    Task StopImportsAsync(DateTimeOffset at, CancellationToken cancellationToken);
}

/// <summary>How many levels, topics, lines and word lists differed.</summary>
public sealed record DraftChanges(int Added, int Changed, int Removed);
