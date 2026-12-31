using Gandrius.Application.Course;

namespace Gandrius.Infrastructure.Course;

/// <summary>Where the course is written. There's only one row.</summary>
internal sealed class StoredSource
{
    public int Id { get; init; } = 1;

    public required CourseSource Source { get; set; }

    public required DateTimeOffset Since { get; set; }
}
