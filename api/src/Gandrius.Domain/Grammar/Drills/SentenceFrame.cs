using System.Text.RegularExpressions;

namespace Gandrius.Domain.Grammar.Drills;

/// <summary>A sentence around its gap.</summary>
internal sealed partial class SentenceFrame
{
    private readonly HashSet<string> _words;

    private SentenceFrame(string before, string after, Gap gap, bool isCapitalised)
    {
        Before = before;
        After = after;
        Gap = gap;
        IsCapitalised = isCapitalised;
        _words = [.. WordsIn($"{before} {after}")];
        WordsBeforeGap = WordsIn(before);
        ClauseBeforeGap = WordsIn(ClauseEnd.Split(before)[^1]);
        ClauseAfterGap = WordsIn(ClauseEnd.Split(after)[0]).TakeWhile(word => word != "ir").ToArray();
        WordBeforeGap = before
            .Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries)
            .LastOrDefault(string.Empty)
            .Replace(",", string.Empty, StringComparison.Ordinal)
            .Replace(".", string.Empty, StringComparison.Ordinal)
            .ToLowerInvariant();
    }

    public string Before { get; }

    public string After { get; }

    public Gap Gap { get; }

    /// <summary>Whether the answer starts the sentence.</summary>
    public bool IsCapitalised { get; }

    /// <summary>In lower case, without punctuation. Empty if the sentence starts with the gap.</summary>
    public string WordBeforeGap { get; }

    /// <summary>All words before the gap, in lower case.</summary>
    public IReadOnlyList<string> WordsBeforeGap { get; }

    /// <summary>The words before the gap that belong to its verb: a comma starts another clause, with its own subject.</summary>
    public IReadOnlyList<string> ClauseBeforeGap { get; }

    /// <summary>The words after the gap that belong to its verb. After "ir" (and), another verb may follow.</summary>
    public IReadOnlyList<string> ClauseAfterGap { get; }

    [GeneratedRegex(@"[.,;:!?–—]")]
    private static partial Regex ClauseEnd { get; }

    [GeneratedRegex(@"^(?<before>.*)\{(?<capital>\^?)(?<word>[^:}@]+)(@(?<noun>[^:}]+))?:(?<form>[^}]+)\}(?<after>.*)\z", RegexOptions.ExplicitCapture)]
    private static partial Regex Pattern { get; }

    [GeneratedRegex(@"\p{L}+")]
    private static partial Regex Word { get; }

    public static GrammarResult<SentenceFrame> Parse(string text)
    {
        if (Pattern.Match(Spelling.Compose(text)) is not { Success: true, Groups: var groups })
        {
            return new GrammarError.BadFrame();
        }

        string? noun = groups["noun"] is { Success: true, Value: var value } ? value : null;
        if (!Gap.Parse(groups["word"].Value, noun, groups["form"].Value).TryGet(out Gap? gap, out GrammarError? error))
        {
            return error;
        }

        return new SentenceFrame(groups["before"].Value, groups["after"].Value, gap, groups["capital"].Length > 0);
    }

    /// <summary>Whether the sentence has this word outside the gap, in any letter case.</summary>
    public bool Has(string word) => _words.Contains(word.ToLowerInvariant());

    /// <summary>Whether this whole word comes right after the gap, in any letter case.</summary>
    public bool Continues(string word)
    {
        string rest = After.TrimStart();
        return rest.StartsWith(word, StringComparison.OrdinalIgnoreCase)
            && (rest.Length == word.Length || !char.IsLetter(rest[word.Length]));
    }

    private static string[] WordsIn(string text) => [.. Word.Matches(text.ToLowerInvariant()).Select(match => match.Value)];
}
