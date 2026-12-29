using System.Text.RegularExpressions;
using Gandrius.Domain.Course;

namespace Gandrius.Application.Course;

/// <summary>Turns the draft into the next live version of the course, if nothing is wrong with it.</summary>
public sealed partial class ReleaseCourse(
    ICourseDraftStore drafts, IReleaseStore releases, ICourseGrammar grammar, TimeProvider clock)
{
    public async Task<ReleaseResult> ExecuteAsync(CancellationToken cancellationToken)
    {
        var draft = await drafts.LoadAsync(cancellationToken);
        var problems = draft.FindProblems().ToList();
        var lines = draft.Lines.Select(line => Finish(line, draft.Lexicon, problems)).OfType<ReleasedLine>().ToList();
        problems.AddRange(FindUnknownWords(lines, draft.Lexicon));
        if (problems.Count > 0)
        {
            return new CourseRefused(problems);
        }

        var course = new ReleasedCourse(LevelsOf(draft), lines);
        var hash = CourseJson.HashOf(course);
        var live = await releases.FindLiveAsync(cancellationToken);
        return live?.ContentHash == hash
            ? new CourseUnchanged(live.Number)
            : new CourseReleased(await releases.AddLiveAsync(course, hash, clock.GetUtcNow(), cancellationToken));
    }

    private ReleasedLine? Finish(Line line, Lexicon lexicon, List<CourseProblem> problems)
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

    private IEnumerable<CourseProblem> FindUnknownWords(IEnumerable<ReleasedLine> lines, Lexicon lexicon)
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

public abstract record ReleaseResult;

public sealed record CourseReleased(int Number) : ReleaseResult;

/// <summary>The draft says the same as the live version, so no new one was made.</summary>
public sealed record CourseUnchanged(int Number) : ReleaseResult;

public sealed record CourseRefused(IReadOnlyList<CourseProblem> Problems) : ReleaseResult;
