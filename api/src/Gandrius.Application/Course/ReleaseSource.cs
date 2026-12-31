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
            .. draft.Topics.Select(topic => new SourceTopic(
                topic.Id,
                topic.LevelNumber,
                topic.Description,
                topic.Lessons,
                // Empty lists say the same as none.
                topic.Practice.Any(sentences => sentences.Count > 0) ? topic.Practice : [])),
        ],
        [.. draft.Lines.Select(line => new SourceLine(line.Id, line.TopicId, line.Content))],
        draft.Lexicon);

    /// <summary>What the files in git would be released as. Their lines that aren't ready stay as they are live, or away.</summary>
    public static ReleaseSource OfFiles(CourseDraft files, ReleaseSource? live) => Of(ForRelease(files, live: null, live));

    /// <summary>What the next release would be made from. A line that waits is in it as learners have it now.</summary>
    /// <param name="liveSource">Null when the live release is older than this.</param>
    public static CourseDraft ForRelease(CourseDraft draft, Release? live, ReleaseSource? liveSource) => draft.ForRelease(
        // The finished drills of an old release are still better than nothing: they only lose their rule.
        liveSource?.Lines.ToDictionary(line => line.Id, line => line.Content) ?? live.ContentsById(),
        live.TopicIds());

    public bool IsSameAs(ReleaseSource? other) => other is not null && CourseJson.Write(this) == CourseJson.Write(other);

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
