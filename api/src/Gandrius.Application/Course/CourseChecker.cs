using System.Text.RegularExpressions;
using Gandrius.Domain.Course;
using Gandrius.Domain.Grammar.Drills;

namespace Gandrius.Application.Course;

/// <summary>Fills in the drills of a draft and finds everything that would stop it from being released.</summary>
public sealed partial class CourseChecker(ICourseGrammar grammar)
{
    public CourseCheck Check(CourseDraft draft)
    {
        var (lines, problems) = CheckLines(draft);
        return problems.Count > 0
            ? new CourseCheck(null, problems, lines)
            : new CourseCheck(
                new ReleasedCourse(LevelsOf(draft), new WordPages(grammar, draft.Lexicon).AddTo(lines)), [], lines);
    }

    /// <summary>The same without the finished course, which takes far longer than finding out what's wrong.</summary>
    public CheckedLines CheckLines(CourseDraft draft)
    {
        var problems = draft.FindProblems().ToList();
        var lines = draft.Lines.Select(line => Finish(line, draft.Lexicon, problems)).OfType<ReleasedLine>().ToList();
        problems.AddRange(FindUnknownWords(draft, lines));
        problems.AddRange(FindUntaughtWords(draft, lines));
        return new CheckedLines(lines, problems);
    }

    private ReleasedLine? Finish(Line line, CourseLexicon lexicon, List<CourseProblem> problems)
    {
        var content = line.Content;
        DrillAim? aim = null;
        if (content is FramedDrill framed)
        {
            var expansion = grammar.Expand(line.Id, framed, lexicon);
            problems.AddRange(expansion.Problems.Select(message => new CourseProblem(line.Id, message)));
            if (expansion.Drill is null)
            {
                return null;
            }

            (content, aim) = (expansion.Drill, expansion.Aim);
        }
        else if (content is Table table)
        {
            var expansion = grammar.Fill(table, lexicon);
            problems.AddRange(expansion.Problems.Select(message => new CourseProblem(line.Id, message)));
            if (expansion.Table is null)
            {
                return null;
            }

            (content, aim) = (expansion.Table, new DrillAim(expansion.Table.Form, Use: null));
        }
        else if (content is WrittenDrill byHand && byHand.FindAnswer()?.Name is { } name && grammar.FormNamed(name) is { } form)
        {
            aim = new DrillAim(form, Use: null);
        }

        var mistakes = content switch
        {
            Word word => word.FindProblems(),
            WrittenDrill written => written.FindProblems(),
            _ => [],
        };
        problems.AddRange(mistakes.Select(message => new CourseProblem(line.Id, message)));

        return new ReleasedLine(line.Id, content, Aim: aim);
    }

    /// <summary>
    /// In a drill that the rules can't finish, only the words around the gap can be looked up. A table that they can't fill
    /// has said that already.
    /// </summary>
    private IEnumerable<CourseProblem> FindUnknownWords(CourseDraft draft, IReadOnlyList<ReleasedLine> lines)
    {
        var known = draft.Lexicon.CheckedByHand.ToHashSet();
        var finished = lines.Select(line => line.Id).ToHashSet();
        var texts = lines.Select(line => (line.Id, Texts: line.Content.Lithuanian)).Concat(
            from line in draft.Lines
            where !finished.Contains(line.Id)
            let framed = line.Content as FramedDrill
            where framed is not null
            select (line.Id, Texts: (IEnumerable<string>)[FormToFill().Replace(framed.Frame.Normalize(), "")]));
        return
            from line in texts
            from word in line.Texts.SelectMany(WordsIn).Distinct()
            where !known.Contains(word) && !grammar.IsWord(word)
            select new CourseProblem(line.Id, $"not in the dictionary: {word}") { UnknownWord = word };
    }

    /// <summary>
    /// A Practice sentence is made of words that its New step teaches, or one before it. A table teaches nothing new either:
    /// its verb has come by then, and a drill of its time.
    /// </summary>
    private IEnumerable<CourseProblem> FindUntaughtWords(CourseDraft draft, IEnumerable<ReleasedLine> lines)
    {
        var finished = lines.DistinctBy(line => line.Id).ToDictionary(line => line.Id);
        var textOf = finished.Values.Where(line => line.Content is not FilledTable)
            .ToDictionary(line => line.Id, line => line.Content.Lithuanian.First());
        // A drill that the rules can't finish is a problem already. It still teaches its words.
        foreach (var line in draft.Lines)
        {
            if (line.Content is FramedDrill framed)
            {
                textOf.TryAdd(line.Id, FormToFill().Replace(framed.Frame.Normalize(), "${word}"));
            }
        }

        IEnumerable<string> WordsOf(string lineId) => WordsIn(textOf.GetValueOrDefault(lineId, "").ToLowerInvariant());

        var taught = new TaughtWords(grammar, draft.Lexicon.Verbs);
        HashSet<DrillForm> trained = [];
        var lessons = draft.Topics.SelectMany(topic => topic.Lessons.Select((ids, i) => (topic, i, ids)));
        foreach (var (topic, index, lesson) in lessons)
        {
            taught.Add(lesson.SelectMany(WordsOf));

            var released = lesson.Select(id => finished.GetValueOrDefault(id)).OfType<ReleasedLine>().ToList();
            trained.UnionWith(released.Where(line => line.Content is WrittenDrill).Select(line => line.Aim?.Form).OfType<DrillForm>());
            foreach (var line in released)
            {
                if (line.Content is FilledTable table && !(trained.Contains(table.Form) && taught.Has(table.Text.ToLowerInvariant())))
                {
                    yield return new CourseProblem(
                        line.Id, $"lesson {index + 1} of {topic.Id} comes before the word {table.Text}, or before a drill of its form");
                }
            }

            foreach (var id in topic.Practice.ElementAtOrDefault(index) ?? [])
            {
                foreach (var word in WordsOf(id).Distinct().Where(word => !taught.Has(word)))
                {
                    yield return new CourseProblem(id, $"not taught by lesson {index + 1} of {topic.Id}: {word}");
                }
            }
        }
    }

    private static IEnumerable<string> WordsIn(string text) => LettersOnly().Matches(text).Select(match => match.Value);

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
                topic.Lessons,
                topic.Practice));
        return [.. draft.Levels.Select(level => new ReleasedLevel(level.Number, level.Name, [.. topics[level.Number]]))];
    }

    [GeneratedRegex(@"\{\^?(?<word>[^:}@]*)[^}]*\}")]
    private static partial Regex FormToFill();

    [GeneratedRegex(@"\p{L}+")]
    private static partial Regex LettersOnly();
}

/// <param name="Lines">Every line that could be finished, also when something else is wrong.</param>
public sealed record CheckedLines(IReadOnlyList<ReleasedLine> Lines, IReadOnlyList<CourseProblem> Problems);

/// <param name="Course">Null when there are problems.</param>
/// <param name="Lines">Every line that could be finished, also when something else is wrong.</param>
public sealed record CourseCheck(
    ReleasedCourse? Course, IReadOnlyList<CourseProblem> Problems, IReadOnlyList<ReleasedLine> Lines);
