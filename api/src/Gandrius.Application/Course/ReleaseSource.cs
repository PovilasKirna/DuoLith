using Gandrius.Domain.Course;

namespace Gandrius.Application.Course;

/// <summary>
/// What a release was made from, as editors write it: before the grammar rules fill in the endings, and with the dictionary.
/// It has nothing that waits for a later release. Changing its form makes stored ones unreadable.
/// </summary>
public sealed record ReleaseSource(
    IReadOnlyList<Level> Levels, IReadOnlyList<SourceTopic> Topics, IReadOnlyList<SourceLine> Lines, CourseLexicon Lexicon)
{
    public static ReleaseSource Of(CourseDraft draft) => new(
        draft.Levels,
        [
            .. draft.Topics.Select(topic =>
                new SourceTopic(topic.Id, topic.LevelNumber, topic.Description, topic.Lessons, topic.Practice)),
        ],
        [.. draft.Lines.Select(line => new SourceLine(line.Id, line.TopicId, line.Content))],
        draft.Lexicon);

    public CourseDraft ToDraft() => new(
        Levels,
        [
            .. Topics.GroupBy(topic => topic.Level).SelectMany(level => level.Index()).Select(topic => new Topic(
                topic.Item.Id, topic.Item.Level, topic.Index, topic.Item.Description, topic.Item.Lessons, topic.Item.Practice)),
        ],
        [
            .. Lines.GroupBy(line => line.TopicId).SelectMany(topic => topic.Index())
                .Select(line => new Line(line.Item.Id, line.Item.TopicId, line.Index, line.Item.Content)),
        ],
        Lexicon);
}

public sealed record SourceTopic(
    string Id,
    int Level,
    TopicDescription Description,
    IReadOnlyList<IReadOnlyList<string>> Lessons,
    IReadOnlyList<IReadOnlyList<string>> Practice);

public sealed record SourceLine(string Id, string TopicId, LineContent Content);
