using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

namespace Gandrius.Domain.Course;

/// <summary>Ids of lines and topics are part of web addresses, and progress is stored under them.</summary>
public static partial class CourseId
{
    /// <summary>
    /// For new lines and topics. Lessons are named after their topic, as in "raides-2", and have to fit in what progress
    /// accepts.
    /// </summary>
    public const int MaxLengthInCourse = 80;

    private const int MaxLength = 100;
    private const int MostLettersOfText = 40;

    /// <summary>For ids that come from outside: of a line, a topic or a lesson.</summary>
    public static bool IsValid(string? id) => id is { Length: <= MaxLength } && Allowed().IsMatch(id);

    /// <summary>
    /// A new id for a line, that says what it is: "4p-kur-yra-stotis" for a phrase in level 4. Nobody can choose one, because
    /// progress is stored under it for good.
    /// </summary>
    /// <param name="isTaken">Also true for a line that was taken out.</param>
    public static string ForLine(int level, LineContent content, Func<string, bool> isTaken)
    {
        var (kind, text) = content switch
        {
            Word word => ("w", word.Text),
            Phrase phrase => ("p", phrase.Text),
            WrittenDrill drill => ("d", drill.Text.Replace("[", "").Replace("]", "")),
            FramedDrill drill => ("d", FormOfAWord().Replace(drill.Frame, "")),
            Table table => ("t", $"{table.Text} {table.Form}"),
            Pair pair => ("r", pair.Lithuanian.First()),
            Number number => ("n", number.Text),
            // Two talks can start with the same words.
            Talk talk => ("s", talk.Translation),
            _ => throw new ArgumentException($"No id for a {content.GetType().Name}", nameof(content)),
        };
        var words = InPlainLetters(text);
        var id = words.Length > 0 ? $"{level}{kind}-{words}" : $"{level}{kind}";
        return Enumerable.Range(1, int.MaxValue).Select(number => number == 1 ? id : $"{id}-{number}").First(each => !isTaken(each));
    }

    /// <summary>A new id for a topic, from its name: "mano-gimtadienis".</summary>
    /// <param name="others">Of all topics. Their steps are named after them, so "raides-2" is taken by "raides".</param>
    public static string ForTopic(string name, IReadOnlyCollection<string> others)
    {
        var words = InPlainLetters(name);
        var id = words.Length > 0 ? words : "tema";
        return Enumerable.Range(1, int.MaxValue).Select(number => number == 1 ? id : $"{id}-t{number}")
            .First(each => !others.Any(other => other == each || IsStepOf(other, each) || IsStepOf(each, other)));

        static bool IsStepOf(string id, string topic) =>
            id.StartsWith($"{topic}-", StringComparison.Ordinal) && StepPlan.IsPart(id[(topic.Length + 1)..]);
    }

    private static string InPlainLetters(string text)
    {
        var plain = string.Concat(text.ToLowerInvariant().Normalize(NormalizationForm.FormD)
            .Where(letter => CharUnicodeInfo.GetUnicodeCategory(letter) != UnicodeCategory.NonSpacingMark));
        var words = string.Join('-', PlainWords().Matches(plain).Select(match => match.Value));
        return words[..Math.Min(words.Length, MostLettersOfText)].Trim('-');
    }

    internal static string Checked(string id) =>
        Allowed().IsMatch(id)
            ? id
            : throw new ArgumentException($"“{id}” is not an id: use a to z, 0 to 9 and hyphens.", nameof(id));

    [GeneratedRegex(@"^[a-z0-9]+(-[a-z0-9]+)*\z")]
    private static partial Regex Allowed();

    [GeneratedRegex(":[^}]*")]
    private static partial Regex FormOfAWord();

    [GeneratedRegex("[a-z0-9]+")]
    private static partial Regex PlainWords();
}
