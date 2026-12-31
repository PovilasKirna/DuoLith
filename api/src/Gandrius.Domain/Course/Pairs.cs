using System.Text.RegularExpressions;

namespace Gandrius.Domain.Course;

/// <summary>
/// Someone does something to someone, and it could be the other way round. Only the ending says which, because the order of
/// the words is free.
/// </summary>
/// <param name="Text">The one it's done to stands in square brackets: "[Šunį] mato katė."</param>
/// <param name="Translation">The verb stands in square brackets: "The cat [sees] the dog."</param>
/// <param name="Who">The line of the word for the one who does it, for the picture.</param>
/// <param name="Whom">The line of the word for the other one.</param>
public sealed partial record Pair(string Text, string Translation, string Who, string Whom) : LineContent(Translation)
{
    public override IEnumerable<string> Lithuanian => [WithoutBrackets(Text)];

    /// <summary>In small letters: "šunį". Null when nothing is in brackets.</summary>
    public string? MarkedWord => Brackets().Match(Text) is { Success: true } match ? match.Groups["marked"].Value.ToLowerInvariant() : null;

    public IEnumerable<string> FindProblems()
    {
        if (MarkedWord is null)
        {
            yield return "needs square brackets around the one that it's done to";
        }

        if (!Sentence().IsMatch(Translation))
        {
            yield return "needs square brackets around the verb of the translation, with someone before and after it";
        }

        if (Who == Whom)
        {
            yield return "has the same picture twice";
        }
    }

    /// <summary>Only for a pair without problems.</summary>
    public FinishedPair Finish()
    {
        var sentence = Sentence().Match(Translation).Groups;
        var (who, verb, whom) = (sentence["who"].Value, sentence["verb"].Value, sentence["whom"].Value);
        return new FinishedPair(
            WithoutBrackets(Text),
            WithoutBrackets(Translation),
            $"{char.ToUpperInvariant(whom[0])}{whom[1..]} {verb} {char.ToLowerInvariant(who[0])}{who[1..]}{sentence["end"].Value}",
            $"Who {verb} whom?",
            $"The accusative, {MarkedWord}, says whom. The order of the words doesn’t change that.",
            Who,
            Whom);
    }

    private static string WithoutBrackets(string text) => text.Replace("[", "").Replace("]", "");

    [GeneratedRegex(@"^[^\[\]]*\[(?<marked>\p{L}+)\][^\[\]]*$")]
    private static partial Regex Brackets();

    [GeneratedRegex(@"^(?<who>[^\[\]]+) \[(?<verb>[^\[\]]+)\] (?<whom>[^\[\]]+?)(?<end>[.!]?)$")]
    private static partial Regex Sentence();
}

/// <summary>A pair with both of its answers.</summary>
/// <param name="Swapped">The wrong answer: "The dog sees the cat."</param>
/// <param name="Question">"Who sees whom?"</param>
public sealed record FinishedPair(
    string Text,
    string Translation,
    string Swapped,
    string Question,
    string Tip,
    string Who,
    string Whom) : LineContent(Translation)
{
    public override IEnumerable<string> Lithuanian => [Text];
}
