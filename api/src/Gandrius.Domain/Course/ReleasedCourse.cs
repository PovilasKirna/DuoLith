namespace Gandrius.Domain.Course;

public sealed record ReleasedLevel(int Number, string Name, IReadOnlyList<ReleasedTopic> Topics);

/// <param name="Lessons">Line ids of each lesson, without the review.</param>
public sealed record ReleasedTopic(
    string Id,
    string Name,
    string Translation,
    string Grammar,
    IReadOnlyList<IReadOnlyList<string>> Lessons);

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
        Levels = levels;
        Lines = lines;
        _lines = lines.ToDictionary(line => line.Id);
        _topics = levels.SelectMany(level => level.Topics).ToDictionary(topic => topic.Id);
        _lessons = levels
            .SelectMany(level => level.Topics.SelectMany(topic => LessonsIn(topic, level.Number)))
            .ToDictionary(lesson => lesson.Id);
        _lessonsByTopic = _lessons.Values.ToLookup(lesson => lesson.TopicId);
    }

    public IReadOnlyList<ReleasedLevel> Levels { get; }

    public IReadOnlyList<ReleasedLine> Lines { get; }

    public ReleasedTopic? FindTopic(string id) => _topics.GetValueOrDefault(id);

    public Lesson? FindLesson(string id) => _lessons.GetValueOrDefault(id);

    /// <summary>The lessons of a topic in order, ending with its review.</summary>
    public IEnumerable<Lesson> LessonsOf(ReleasedTopic topic) => _lessonsByTopic[topic.Id];

    public IEnumerable<ReleasedLine> LinesOf(Lesson lesson) => lesson.LineIds.Select(id => _lines[id]);

    /// <summary>
    /// Words from outside the lesson to offer as wrong answers: first from its topic, then from the start of the course.
    /// </summary>
    public IEnumerable<ReleasedLine> WrongOptionsFor(Lesson lesson) =>
        AllLineIds(_topics[lesson.TopicId])
            .Select(id => _lines[id])
            .Concat(Lines)
            .Where(line => line.Content is Word)
            .DistinctBy(line => line.Id)
            .ExceptBy(lesson.LineIds, line => line.Id)
            .Take(WrongOptionCount);

    private static IEnumerable<Lesson> LessonsIn(ReleasedTopic topic, int level) =>
        topic.Lessons
            .Select((lineIds, i) =>
                new Lesson($"{topic.Id}-{i + 1}", $"Lesson {i + 1}", LessonKind.New, lineIds, topic.Id, level))
            .Append(new Lesson($"{topic.Id}-r", "Review", LessonKind.Review, AllLineIds(topic), topic.Id, level));

    private static string[] AllLineIds(ReleasedTopic topic) => [.. topic.Lessons.SelectMany(ids => ids).Distinct()];
}
