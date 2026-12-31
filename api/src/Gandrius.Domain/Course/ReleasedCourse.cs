namespace Gandrius.Domain.Course;

public sealed record ReleasedLevel(int Number, string Name, IReadOnlyList<ReleasedTopic> Topics);

/// <param name="Lessons">Line ids of each New step.</param>
/// <param name="Practice">Line ids of the sentences to practise after each New step. Older releases have none.</param>
public sealed record ReleasedTopic(
    string Id,
    string Name,
    string Translation,
    string Grammar,
    IReadOnlyList<IReadOnlyList<string>> Lessons,
    IReadOnlyList<IReadOnlyList<string>>? Practice = null)
{
    public IReadOnlyList<IReadOnlyList<string>> Practice { get; init; } = Practice ?? [];
}

/// <param name="Content">Never a frame: a release holds the finished drills.</param>
public sealed record ReleasedLine(string Id, LineContent Content);

/// <summary>A finished course, ready to serve. Lines are in the order of the course files.</summary>
public sealed class ReleasedCourse
{
    /// <summary>Enough for four pictures or three meanings that all differ, for every lesson in the course.</summary>
    private const int WrongOptionCount = 14;

    private readonly Dictionary<string, ReleasedLine> _lines;
    private readonly Dictionary<string, ReleasedTopic> _topics;
    private readonly Dictionary<string, Lesson> _lessons;
    private readonly ILookup<string, Lesson> _lessonsByTopic;

    public ReleasedCourse(IReadOnlyList<ReleasedLevel> levels, IReadOnlyList<ReleasedLine> lines)
    {
        var later = lines.Where(line => line.Content is LaterLine).Select(line => line.Id).ToHashSet();
        IsWhole = later.Count == 0;
        if (!IsWhole)
        {
            lines = [.. lines.Where(line => !later.Contains(line.Id))];
            levels = [.. levels.Select(level => level with { Topics = [.. level.Topics.Select(topic => Without(later, topic))] })];
        }

        Levels = levels;
        Lines = lines;
        _lines = lines.ToDictionary(line => line.Id);
        var topics = levels.SelectMany(level => level.Topics, (level, topic) => (Level: level.Number, Topic: topic)).ToList();
        _topics = topics.ToDictionary(each => each.Topic.Id, each => each.Topic);
        _lessons = topics
            .SelectMany((each, i) => StepPlan.StepsOf(
                each.Topic, each.Level, i > 0 ? topics[i - 1].Topic : null, id => _lines[id].Content is WrittenDrill))
            .Where(lesson => lesson.LineIds.Count > 0)
            .ToDictionary(lesson => lesson.Id);
        _lessonsByTopic = _lessons.Values.ToLookup(lesson => lesson.TopicId);
    }

    /// <summary>False when lines are left out that only a later version knows.</summary>
    public bool IsWhole { get; }

    public IReadOnlyList<ReleasedLevel> Levels { get; }

    public IReadOnlyList<ReleasedLine> Lines { get; }

    public ReleasedTopic? FindTopic(string id) => _topics.GetValueOrDefault(id);

    public Lesson? FindLesson(string id) => _lessons.GetValueOrDefault(id);

    /// <summary>The steps of a topic in order, ending with its review.</summary>
    public IEnumerable<Lesson> LessonsOf(ReleasedTopic topic) => _lessonsByTopic[topic.Id];

    public IEnumerable<ReleasedLine> LinesOf(Lesson lesson) => lesson.LineIds.Select(id => _lines[id]);

    /// <summary>Everything a topic has, in the order in which learners meet it.</summary>
    public IEnumerable<ReleasedLine> LinesOf(ReleasedTopic topic) =>
        LessonsOf(topic).Where(lesson => lesson.Kind is not LessonKind.Reminder)
            .SelectMany(LinesOf).DistinctBy(line => line.Id);

    /// <summary>What the topic teaches, without the sentences that are only for practice.</summary>
    public IEnumerable<ReleasedLine> LinesTaughtIn(ReleasedTopic topic) =>
        StepPlan.LinesTaughtIn(topic).Select(id => _lines[id]);

    /// <summary>
    /// Words from outside the lesson to offer as wrong answers: first from its topic, then from the start of the course.
    /// </summary>
    public IEnumerable<ReleasedLine> WrongOptionsFor(Lesson lesson) =>
        LinesTaughtIn(_topics[lesson.TopicId])
            .Concat(Lines)
            .Where(line => line.Content is Word)
            .DistinctBy(line => line.Id)
            .ExceptBy(lesson.LineIds, line => line.Id)
            .Take(WrongOptionCount);

    /// <summary>A step stays in its place without its lines, because the ids of the steps after it count from there.</summary>
    private static ReleasedTopic Without(HashSet<string> later, ReleasedTopic topic)
    {
        IReadOnlyList<IReadOnlyList<string>> Known(IReadOnlyList<IReadOnlyList<string>> lists) =>
            [.. lists.Select(ids => ids.Where(id => !later.Contains(id)).ToList())];

        return topic with { Lessons = Known(topic.Lessons), Practice = Known(topic.Practice) };
    }
}
