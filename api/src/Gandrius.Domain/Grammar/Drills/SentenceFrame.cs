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
        _words = [.. Word.Matches($"{before} {after}".ToLowerInvariant()).Select(match => match.Value)];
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
}
