namespace Gandrius.Domain.Course;

/// <summary>Everything that the next release will be made from. A draft may be unfinished; a release may not.</summary>
public sealed record CourseDraft(
    IReadOnlyList<Level> Levels,
    IReadOnlyList<Topic> Topics,
    IReadOnlyList<Line> Lines,
    CourseLexicon Lexicon)
{
    /// <summary>Finds repeated and overlong ids, and lessons that can't be played.</summary>
    public IEnumerable<CourseProblem> FindProblems()
    {
        var lineIds = Lines.Select(line => line.Id).ToHashSet();
        return
        [
            .. Repeated(Lines.Select(line => line.Id)).Select(id => new CourseProblem(id, "repeated line id")),
            .. Repeated(Topics.Select(topic => topic.Id)).Select(id => new CourseProblem(id, "repeated topic id")),
            .. Lines.Select(line => line.Id).Concat(Topics.Select(topic => topic.Id))
                .Where(id => id.Length > CourseId.MaxLengthInCourse)
                .Select(id => new CourseProblem(id, $"id longer than {CourseId.MaxLengthInCourse} characters")),
            .. Topics.SelectMany(topic => FindLessonProblems(topic, lineIds)),
        ];
    }

    private static IEnumerable<CourseProblem> FindLessonProblems(Topic topic, HashSet<string> lineIds)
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

            foreach (var id in Repeated(lesson))
            {
                yield return new CourseProblem(topic.Id, $"{name} repeats line {id}");
            }
        }
    }

    private static IEnumerable<string> Repeated(IEnumerable<string> ids) =>
        ids.CountBy(id => id).Where(count => count.Value > 1).Select(count => count.Key);
}
