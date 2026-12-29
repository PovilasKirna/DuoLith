namespace Gandrius.Domain.Course;

public enum LessonKind
{
    New,

    /// <summary>Goes over every line of a topic.</summary>
    Review,
}

/// <param name="Id">"raides-1", or "raides-r" for the review. Progress is stored under it.</param>
public sealed record Lesson(
    string Id,
    string Name,
    LessonKind Kind,
    IReadOnlyList<string> LineIds,
    string TopicId,
    int LevelNumber);
