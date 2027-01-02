namespace Gandrius.Domain.Course;

/// <summary>Everything that the next release will be made from. A draft may be unfinished; a release may not.</summary>
public sealed record CourseDraft(
    IReadOnlyList<Level> Levels,
    IReadOnlyList<Topic> Topics,
    IReadOnlyList<Line> Lines,
    CourseLexicon Lexicon)
{
    /// <summary>The course without the lines that were taken out, also in the lessons.</summary>
    public CourseDraft WithoutTakenOut() => Without(line => line.TakenOutAt is not null);

    /// <summary>
    /// What a release is made of: a line that isn't ready yet stays as it is live, or away when it's new. Taking a line
    /// out is a decision of its own, so it counts whether its text is ready or not.
    /// </summary>
    /// <param name="live">What the live version was made of, by the ids of its lines.</param>
    /// <param name="liveTopics">The topics that learners have. Null before the first release, when nothing can wait for a later one.</param>
    public CourseDraft ForRelease(IReadOnlyDictionary<string, LineContent> live, IReadOnlySet<string>? liveTopics = null)
    {
        var waiting = FindWaitingTopics(liveTopics);
        var draft = (waiting.Count == 0 ? this : this with
        {
            Topics = [.. Topics.Where(topic => !waiting.Contains(topic.Id))],
            Lines = [.. Lines.Where(line => !waiting.Contains(line.TopicId))],
        }).Without(line => line.TakenOutAt is not null || (line.IsHeld && !live.ContainsKey(line.Id)));
        return draft with
        {
            Lines =
            [
                .. InFileOrder(draft.Lines.Select(line =>
                    line.IsHeld ? new Line(line.Id, line.TopicId, line.Position, live[line.Id]) : line)),
            ],
        };
    }

    /// <summary>
    /// The topics that learners don't have yet, and don't get with the next release either: one of their lines isn't ready,
    /// or one of their lessons is empty. Otherwise a release would have half a topic. One without lessons is only a plan.
    /// </summary>
    public IReadOnlySet<string> FindWaitingTopics(IReadOnlySet<string>? liveTopics)
    {
        if (liveTopics is null)
        {
            return new HashSet<string>();
        }

        var held = Lines.Where(line => line.IsHeld && line.TakenOutAt is null).Select(line => line.TopicId).ToHashSet();
        return WithoutTakenOut().Topics
            .Where(topic => !liveTopics.Contains(topic.Id) && topic.Lessons.Count > 0)
            .Where(topic => held.Contains(topic.Id) || topic.Lessons.Any(lesson => lesson.Count == 0))
            .Select(topic => topic.Id)
            .ToHashSet();
    }

    /// <summary>
    /// Each topic has its words first, then its phrases, then its drills, its tables, its pairs, its numbers and its talks,
    /// as the files in course/ do. A line that was added in the panel comes last in its topic otherwise, and then the copy in
    /// git would be a different course.
    /// </summary>
    private static IEnumerable<Line> InFileOrder(IEnumerable<Line> lines) =>
        lines.GroupBy(line => line.TopicId).SelectMany(topic => topic.OrderBy(line => line.Content switch
        {
            Word => 0,
            Phrase => 1,
            Table => 3,
            Pair => 4,
            Number => 5,
            Talk => 6,
            _ => 2,
        }));

    private CourseDraft Without(Func<Line, bool> isOut)
    {
        var gone = Lines.Where(isOut).Select(line => line.Id).ToHashSet();
        return gone.Count == 0 ? this : this with
        {
            Topics = [.. Topics.Select(topic => new Topic(
                topic.Id, topic.LevelNumber, topic.Position, topic.Description, Left(topic.Lessons), Left(topic.Practice)))],
            Lines = [.. Lines.Where(line => !gone.Contains(line.Id))],
        };

        IReadOnlyList<IReadOnlyList<string>> Left(IReadOnlyList<IReadOnlyList<string>> lists) =>
            [.. lists.Select(ids => (IReadOnlyList<string>)[.. ids.Where(id => !gone.Contains(id))])];
    }

    /// <summary>Finds repeated and overlong ids, and lessons that can't be played.</summary>
    public IEnumerable<CourseProblem> FindProblems()
    {
        var lineIds = Lines.Select(line => line.Id).ToHashSet();
        var talkIds = Lines.Where(line => line.Content is Talk).Select(line => line.Id).ToHashSet();
        var practiceIds = Lines.Where(line => line.Content is Phrase).Select(line => line.Id).Concat(talkIds).ToHashSet();
        return
        [
            .. Repeated(Lines.Select(line => line.Id)).Select(id => new CourseProblem(id, "repeated line id")),
            .. Repeated(Topics.Select(topic => topic.Id)).Select(id => new CourseProblem(id, "repeated topic id")),
            .. Lines.Select(line => line.Id).Concat(Topics.Select(topic => topic.Id))
                .Where(id => id.Length > CourseId.MaxLengthInCourse)
                .Select(id => new CourseProblem(id, $"id longer than {CourseId.MaxLengthInCourse} characters")),
            .. Topics.SelectMany(topic => FindLessonProblems(topic, lineIds, talkIds)),
            .. Topics.Where(topic => topic.Practice.Count > 0).SelectMany(topic => FindPracticeProblems(topic, practiceIds)),
        ];
    }

    private static IEnumerable<CourseProblem> FindLessonProblems(Topic topic, HashSet<string> lineIds, HashSet<string> talkIds)
    {
        foreach (var (index, lesson) in topic.Lessons.Index())
        {
            var name = $"lesson {index + 1}";
            if (lesson.Count == 0)
            {
                yield return new CourseProblem(topic.Id, $"{name} is empty");
            }

            foreach (var id in lesson.Where(id => !lineIds.Contains(id)))
            {
                yield return new CourseProblem(topic.Id, $"{name} uses unknown line {id}");
            }

            foreach (var id in lesson.Where(talkIds.Contains))
            {
                yield return new CourseProblem(topic.Id, $"{name} uses the talk {id}, which can only be in Practice");
            }

            foreach (var id in Repeated(lesson))
            {
                yield return new CourseProblem(topic.Id, $"{name} repeats line {id}");
            }
        }
    }

    private static IEnumerable<CourseProblem> FindPracticeProblems(Topic topic, HashSet<string> practiceIds)
    {
        if (topic.Practice.Count != topic.Lessons.Count)
        {
            yield return new CourseProblem(
                topic.Id, $"{topic.Practice.Count} lists of Practice for {topic.Lessons.Count} lessons");
        }

        var practised = topic.Practice.SelectMany(ids => ids).ToList();
        foreach (var id in practised.Where(id => !practiceIds.Contains(id)))
        {
            yield return new CourseProblem(topic.Id, $"Practice uses {id}, which isn't a phrase or a talk");
        }

        foreach (var id in Repeated(practised.Concat(topic.Lessons.SelectMany(ids => ids).Distinct())).Intersect(practised))
        {
            yield return new CourseProblem(topic.Id, $"Practice repeats line {id}");
        }
    }

    private static IEnumerable<string> Repeated(IEnumerable<string> ids) =>
        ids.CountBy(id => id).Where(count => count.Value > 1).Select(count => count.Key);
}
