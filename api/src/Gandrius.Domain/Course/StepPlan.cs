using System.Text.RegularExpressions;

namespace Gandrius.Domain.Course;

/// <summary>
/// Which steps a topic has, how many lessons each takes, and which lines come in them. The website gets them with the
/// course. Only tools/steps.js does the same, for the copy that the tests of the website use.
/// </summary>
internal static partial class StepPlan
{
    private const int ManyLines = 7;
    private const int SentencesForAnotherPart = 5;
    private const int MostPracticeParts = 5;

    /// <param name="before">The topic before it, also when that is in another level. Null for the first of the course.</param>
    public static IEnumerable<Lesson> StepsOf(
        ReleasedTopic topic, int level, ReleasedTopic? before, Func<string, bool> isDrill, Func<string, bool> isTalk)
    {
        Lesson Step(string part, string name, LessonKind kind, int parts, IEnumerable<string> lineIds) =>
            new($"{topic.Id}-{part}", name, kind, parts, [.. lineIds.Distinct()], topic.Id, level);

        List<string> practised = [];
        foreach (var (index, taught) in topic.Lessons.Index())
        {
            var number = index + 1;
            yield return Step($"{number}", $"Lesson {number}", LessonKind.New, taught.Count < ManyLines ? 3 : 4, taught);

            // A talk comes on top of what the step has without it, and isn't repeated in the ones after it.
            var practice = topic.Practice.ElementAtOrDefault(index) ?? [];
            var talks = practice.Where(isTalk);
            var sentences = practice.Where(id => !isTalk(id)).ToList();
            var own = sentences.Count > 0 ? [.. sentences, .. taught.Where(isDrill)] : taught;
            var parts = Math.Min(MostPracticeParts, 2 + (sentences.Count / SentencesForAnotherPart));
            yield return Step($"p{number}", $"Practice {number}", LessonKind.Variations, parts, [.. own, .. talks, .. practised]);
            practised.AddRange(own);

            if (index == 0 && before is not null)
            {
                yield return Step("b", "Reminder", LessonKind.Reminder, 2, LinesTaughtIn(before));
            }
        }

        yield return Step(
            "r", "Review", LessonKind.Review, 1, [.. LinesTaughtIn(topic), .. topic.Practice.SelectMany(ids => ids)]);
    }

    /// <summary>Whether a step can end like this. Its id is the one of the topic, a hyphen, and this.</summary>
    public static bool IsPart(string part) => Part().IsMatch(part);

    /// <summary>The lines of the New steps, without Practice sentences.</summary>
    public static IEnumerable<string> LinesTaughtIn(ReleasedTopic topic) =>
        topic.Lessons.SelectMany(ids => ids).Distinct();

    [GeneratedRegex(@"^(p?[0-9]+|b|r)\z")]
    private static partial Regex Part();
}
