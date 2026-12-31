using System.Collections.Concurrent;
using System.Text.RegularExpressions;

namespace Gandrius.Infrastructure.Grammar;

/// <summary>
/// Looks words up in a Hunspell dictionary. The .dic file lists stems with flags, and each flag stands for a group of
/// endings or prefixes in the .aff file. Working back from the word avoids writing out every form of every stem.
/// </summary>
internal sealed class LithuanianDictionary
{
    private const int MostMarks = 2;
    private const int MostSimilar = 3;

    /// <summary>Letters that people without a Lithuanian keyboard, or in a hurry, write for each other.</summary>
    private static readonly string[] Alike = ["aą", "cč", "eęė", "iįy", "sš", "uųū", "zž"];

    // Read when the first word is looked up: serving lessons doesn't need it.
    private readonly Lazy<WordRules> _rules = new(WordRules.Read);

    // The course has a few thousand words, and an editor checks all of them after every change.
    private readonly ConcurrentDictionary<string, IReadOnlyList<string>> _entries = [];

    /// <summary>Whether this is a word in any form. Capitals don't matter.</summary>
    public bool Has(string word) => EntriesOf(word).Count > 0;

    /// <summary>
    /// The stems that this word can come from, each with the prefix that was put in front: "neturi" gives "ne-turėti/…".
    /// </summary>
    public IReadOnlyList<string> EntriesOf(string word) => _entries.GetOrAdd(word, LookUp);

    private IReadOnlyList<string> LookUp(string word) =>
    [
        .. new[] { word, word.ToLowerInvariant(), char.ToUpperInvariant(word[0]) + word[1..].ToLowerInvariant() }
            .Distinct()
            .SelectMany(_rules.Value.EntriesOf),
    ];

    /// <summary>Real words with other marks on one or two letters: "megstu" gives "mėgstu".</summary>
    public IEnumerable<string> SimilarTo(string word) =>
        VariantsOf(word, start: 0, MostMarks).Distinct().Where(other => LookUp(other).Count > 0).Take(MostSimilar);

    /// <summary>Those with one other letter come before those with two.</summary>
    private static IEnumerable<string> VariantsOf(string word, int start, int marks)
    {
        if (marks == 0)
        {
            return [];
        }

        var changed = (
            from place in Enumerable.Range(start, word.Length - start)
            let letter = char.ToLowerInvariant(word[place])
            from other in Alike.FirstOrDefault(letters => letters.Contains(letter)) ?? ""
            where other != letter
            let written = char.IsUpper(word[place]) ? char.ToUpperInvariant(other) : other
            select (Place: place, Word: $"{word[..place]}{written}{word[(place + 1)..]}")).ToList();
        return changed.Select(each => each.Word)
            .Concat(changed.SelectMany(each => VariantsOf(each.Word, each.Place + 1, marks - 1)));
    }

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
