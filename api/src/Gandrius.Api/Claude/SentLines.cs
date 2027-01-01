using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;
using Gandrius.Api.Admin;
using Gandrius.Application.Course;
using ModelContextProtocol;

namespace Gandrius.Api.Claude;

/// <summary>A list of lines as Claude sends it.</summary>
internal static partial class SentLines
{
    public const string Limits = "At least one line, and at most 200.";

    /// <summary>For the descriptions of the tools. Claude knows nothing else about how a line is written.</summary>
    public const string Format =
        """
        How to write a line, by its "kind". "en" is always the English.
        word: "lt", and "syllables" with the stressed one in capitals, such as "šy-KREP-šis", or without it when nobody has said it yet.
        phrase: "lt", "alternatives" with other right answers, and "decoys" with extra wrong tiles. Both lists can be empty.
        frame: an ending drill that the grammar rules finish. "frame" such as "Kava be {cukrus:gen}.", a "rule" from get_rules, and "avoid" with cases that would be right here too, often none.
        drill: an ending drill with choices by hand. "lt" has the answer in square brackets, such as "Kava be cukr[aus].", "options" has the choices, each with its "text" and the "name" of its form: the right one exactly as in the brackets, and wrong ones. "tip" explains the answer.
        table: a verb in all persons. "lt" is its infinitive, and "form" its time as in a frame, such as "prs".
        pair: who does it to whom. "lt" such as "[Šunį] mato katė.", "en" such as "The cat [sees] the dog.", and "who" and "whom" with the ids of two lines of words that have a picture.
        number: a price, a time or a number. "shows" is what it means in digits: "15 €", "3:30" or "15".
        "lesson" counts from 1. With "isPractice", a phrase goes into the Practice sentences after that lesson, and not into the lesson.
        """;

    private const int MostLines = 200;

    /// <exception cref="McpException">Says which line it is that can't be read.</exception>
    public static IReadOnlyList<PlacedLine> Read(IReadOnlyList<LineInList> lines)
    {
        if (lines.Count is 0 or > MostLines)
        {
            throw new McpException($"Nothing was done. {Limits}");
        }

        return [.. lines.Select((line, index) => Read(line, index + 1))];
    }

    private static PlacedLine Read(LineInList? line, int number)
    {
        if (line is null || !line.Line.TryRead(out var content))
        {
            throw new McpException($"Nothing was done, because line {number} can't be read. {WrittenLine.Limits}");
        }

        if (line.IsPractice && line.Line is not WrittenPhrase)
        {
            throw new McpException($"Nothing was done, because line {number} isn't a phrase. Only those go into Practice.");
        }

        return new PlacedLine(line.Lesson, line.IsPractice, content);
    }

    /// <summary>What a mistake in the JSON is about: "Line 3" for one in a list.</summary>
    public static string NameOf(JsonException mistake) =>
        PlaceInList().Match(mistake.Path ?? "") is { Success: true } place
            ? $"Line {int.Parse(place.Groups["index"].ValueSpan, CultureInfo.InvariantCulture) + 1}"
            : "That";

    [GeneratedRegex(@"^\$\[(?<index>\d+)\]")]
    private static partial Regex PlaceInList();
}
