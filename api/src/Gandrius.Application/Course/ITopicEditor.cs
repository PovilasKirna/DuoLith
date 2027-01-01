using Gandrius.Application.Admin;
using Gandrius.Domain.Course;

namespace Gandrius.Application.Course;

/// <summary>Makes topics in the draft, and changes them. Each change is in the history.</summary>
public interface ITopicEditor
{
    /// <returns>Its id, or null when there's no such place for it.</returns>
    Task<string?> AddAsync(TopicPlan plan, Author by, DateTimeOffset at, CancellationToken cancellationToken);

    /// <summary>Claude can't change one that learners have had.</summary>
    /// <param name="seen">What was on the screen, so that nobody writes over someone else's change.</param>
    Task<TopicEditResult> ChangeAsync(
        string id, TopicPlan seen, TopicPlan plan, Author by, DateTimeOffset at, CancellationToken cancellationToken);
}

/// <summary>What an editor decides about a topic. Its lines come later.</summary>
/// <param name="Name">In Lithuanian.</param>
/// <param name="Grammar">What it teaches, in English. Can be empty.</param>
/// <param name="After">The topic before it in the same level. Null when it's the first one.</param>
/// <param name="Lessons">How many it has.</param>
public sealed record TopicPlan(string Name, string Translation, string Grammar, int Level, string? After, int Lessons)
{
    public const int MostLessons = 10;

    /// <param name="topics">Of the whole draft, in the order of the path.</param>
    public static TopicPlan Of(Topic topic, IEnumerable<Topic> topics) => new(
        topic.Description.Name,
        topic.Description.Translation,
        topic.Description.Grammar,
        topic.LevelNumber,
        topics.Where(other => other.LevelNumber == topic.LevelNumber).TakeWhile(other => other.Id != topic.Id).LastOrDefault()?.Id,
        topic.Lessons.Count);

    public bool IsInTheSamePlaceAs(TopicPlan other) => (Level, After, Lessons) == (other.Level, other.After, other.Lessons);
}

public enum TopicEditResult
{
    Done,
    NotFound,

    /// <summary>Someone else has saved it since.</summary>
    ChangedSince,

    /// <summary>
    /// There's no such place, a lesson that would go has lines, or learners have the topic, and then only its texts can change.
    /// </summary>
    NotPossible,

    /// <summary>A release has had it, and then only a person can change it.</summary>
    OnlyByAPerson,
}

/// <summary>Whether learners have a topic.</summary>
public enum TopicState
{
    Live,

    /// <summary>It's new, and the next release takes it along.</summary>
    Ready,

    /// <summary>It's new, and a line of it isn't ready, or a lesson is empty. So the next release leaves it out.</summary>
    Waiting,
}
