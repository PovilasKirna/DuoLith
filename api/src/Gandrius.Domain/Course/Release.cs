namespace Gandrius.Domain.Course;

/// <summary>A numbered version of the course. It never changes once it exists.</summary>
/// <param name="ContentHash">The same for two releases only when their content is the same.</param>
public sealed record Release(int Number, DateTimeOffset ReleasedAt, string ContentHash, ReleasedCourse Course);
