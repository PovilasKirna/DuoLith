using System.Text.RegularExpressions;

namespace Gandrius.Infrastructure.Grammar;

/// <summary>
/// Looks words up in a Hunspell dictionary. The .dic file lists stems with flags, and each flag stands for a group of
/// endings or prefixes in the .aff file. Working back from the word avoids writing out every form of every stem.
/// </summary>
internal sealed class LithuanianDictionary
{
    // Read when the first word is looked up: serving lessons doesn't need it.
    private readonly Lazy<WordRules> _rules = new(WordRules.Read);

    /// <summary>Whether this is a word in any form. Capitals don't matter.</summary>
    public bool Has(string word) => EntriesOf(word).Any();

    /// <summary>
    /// The stems that this word can come from, each with the prefix that was put in front: "neturi" gives "ne-turėti/…".
    /// </summary>
    public IEnumerable<string> EntriesOf(string word) =>
        new[] { word, word.ToLowerInvariant(), char.ToUpperInvariant(word[0]) + word[1..].ToLowerInvariant() }
            .Distinct()
            .SelectMany(_rules.Value.EntriesOf);

    /// <param name="Condition">What the stem must look like for this ending or prefix.</param>
    private sealed record Affix(char Flag, string Strip, string Add, Regex Condition);

    private sealed class WordRules
    {
        // Words with the same stem stay apart: "spinta" is a wardrobe with some endings, and a verb with others.
        private readonly ILookup<string, string> _flagsByStem;
        private readonly List<Affix> _prefixes = [];

        // Groups of endings that a word with a prefix can't have.
        private readonly HashSet<char> _withoutPrefix = [];
        private readonly ILookup<string, Affix> _suffixes;

        private WordRules(IEnumerable<string> stems, IEnumerable<string> affixes)
        {
            _flagsByStem = stems
                .Select(stem => stem.Trim().Split('/'))
                .ToLookup(parts => parts[0], parts => parts.ElementAtOrDefault(1) ?? "");

            List<Affix> suffixes = [];
            foreach (var line in affixes)
            {
                // "SFX A N 3" starts a group: Y when its endings go with prefixes, N when they don't, then their number.
                // "SFX A as o as": for flag A, "as" gives way to "o" in stems that end in "as".
                switch (line.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries))
                {
                    case ["SFX", var flag, "N", _]:
                        _withoutPrefix.Add(flag[0]);
                        break;
                    case ["SFX", var flag, var strip, var add, var condition, ..]:
                        suffixes.Add(ToAffix(flag, strip, add, condition == "." ? "" : $"{condition}$"));
                        break;
                    case ["PFX", var flag, var strip, var add, var condition, ..]:
                        _prefixes.Add(ToAffix(flag, strip, add, condition == "." ? "" : $"^{condition}"));
                        break;
                }
            }

            _suffixes = suffixes.ToLookup(suffix => suffix.Add);
        }

        public static WordRules Read() => new(ReadLines("lt.dic").Skip(1), ReadLines("lt.aff"));

        public IEnumerable<string> EntriesOf(string word) =>
            StemsOf(word, null).Concat(_prefixes
                .Where(prefix =>
                    word.StartsWith(prefix.Add, StringComparison.Ordinal)
                    && prefix.Condition.IsMatch(word[prefix.Add.Length..]))
                .SelectMany(prefix =>
                    StemsOf(word[prefix.Add.Length..], prefix.Flag).Select(stem => $"{prefix.Add}-{stem}")));

        /// <param name="prefix">When set, the stem has to accept this prefix too.</param>
        private IEnumerable<string> StemsOf(string word, char? prefix) =>
            _flagsByStem[word].Where(flags => Accepts(flags, prefix)).Select(flags => $"{word}/{flags}")
                .Concat(Enumerable.Range(0, word.Length + 1).SelectMany(end => _suffixes[word[end..]].SelectMany(suffix =>
                {
                    var stem = word[..end] + suffix.Strip;
                    return _flagsByStem[stem]
                        .Where(flags => flags.Contains(suffix.Flag) && Accepts(flags, prefix)
                            && (prefix is null || !_withoutPrefix.Contains(suffix.Flag))
                            && suffix.Condition.IsMatch(stem))
                        .Select(flags => $"{stem}/{flags}");
                })));

        private static bool Accepts(string flags, char? prefix) => prefix is null || flags.Contains(prefix.Value);

        private static Affix ToAffix(string flag, string strip, string add, string condition) => new(
            flag[0],
            strip == "0" ? "" : strip,
            add.Split('/')[0] is var letters and not "0" ? letters : "",
            new Regex(condition, RegexOptions.CultureInvariant));

        private static IEnumerable<string> ReadLines(string file)
        {
            using var reader = new StreamReader(
                typeof(LithuanianDictionary).Assembly.GetManifestResourceStream(file)
                ?? throw new InvalidOperationException($"{file} isn't part of the build"));
            while (reader.ReadLine() is { } line)
            {
                if (line.Length > 0)
                {
                    yield return line;
                }
            }
        }
    }
}
