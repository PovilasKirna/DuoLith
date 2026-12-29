using System.Text.RegularExpressions;
using Gandrius.Domain.Course;

namespace Gandrius.Application.Course;

/// <summary>Fills in the drills of a draft and finds everything that would stop it from being released.</summary>
public sealed partial class CourseChecker(ICourseGrammar grammar)
{
    public CourseCheck Check(CourseDraft draft)
    {
        var problems = draft.FindProblems().ToList();
        var lines = draft.Lines.Select(line => Finish(line, draft.Lexicon, problems)).OfType<ReleasedLine>().ToList();
        problems.AddRange(FindUnknownWords(lines, draft.Lexicon));
        return problems.Count > 0
            ? new CourseCheck(null, problems)
            : new CourseCheck(new ReleasedCourse(LevelsOf(draft), lines), []);
    }

    private ReleasedLine? Finish(Line line, CourseLexicon lexicon, List<CourseProblem> problems)
    {
        var content = line.Content;
        if (content is FramedDrill framed)
        {
            var expansion = grammar.Expand(line.Id, framed, lexicon);
            problems.AddRange(expansion.Problems.Select(message => new CourseProblem(line.Id, message)));
            if (expansion.Drill is null)
            {
                return null;
            }

            content = expansion.Drill;
        }

        if (content is WrittenDrill written)
        {
            problems.AddRange(written.FindProblems().Select(message => new CourseProblem(line.Id, message)));
        }

        return new ReleasedLine(line.Id, content);
    }

    private IEnumerable<CourseProblem> FindUnknownWords(IEnumerable<ReleasedLine> lines, CourseLexicon lexicon)
    {
        var known = lexicon.CheckedByHand.ToHashSet();
        return
            from line in lines
            from word in line.Content.Lithuanian.SelectMany(text => LettersOnly().Matches(text)).Select(m => m.Value).Distinct()
            where !known.Contains(word) && !grammar.IsWord(word)
            select new CourseProblem(line.Id, $"not in the dictionary: {word}");
    }

    // A topic without lessons is still being planned, so learners don't see it yet.
    private static List<ReleasedLevel> LevelsOf(CourseDraft draft)
    {
        var topics = draft.Topics.Where(topic => topic.Lessons.Count > 0).ToLookup(
            topic => topic.LevelNumber,
            topic => new ReleasedTopic(
                topic.Id,
                topic.Description.Name,
                topic.Description.Translation,
                topic.Description.Grammar,
                topic.Lessons));
        return [.. draft.Levels.Select(level => new ReleasedLevel(level.Number, level.Name, [.. topics[level.Number]]))];
    }

    [GeneratedRegex(@"\p{L}+")]
    private static partial Regex LettersOnly();
}

/// <param name="Course">Null when there are problems.</param>
public sealed record CourseCheck(ReleasedCourse? Course, IReadOnlyList<CourseProblem> Problems);
