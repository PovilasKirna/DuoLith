namespace Gandrius.Domain.Course;

/// <summary>What a step on the path is for. See docs/learning.md.</summary>
public enum LessonKind
{
    /// <summary>Teaches new lines.</summary>
    New,

    /// <summary>Practice: what a New step teaches, in other sentences. "Practice" itself is the Practise page.</summary>
    Variations,

    /// <summary>Brings back the topic before.</summary>
    Reminder,

    /// <summary>The test at the end of a topic, with all its lines.</summary>
    Review,
}

/// <summary>A step on the path. The code calls it a lesson, from when each step was one lesson.</summary>
/// <param name="Id">"raides-1", or "raides-r" for the review. Progress is stored under it.</param>
/// <param name="Parts">How many lessons it takes to finish the step.</param>
public sealed record Lesson(
    string Id,
    string Name,
    LessonKind Kind,
    int Parts,
    IReadOnlyList<string> LineIds,
    string TopicId,
    int LevelNumber);
