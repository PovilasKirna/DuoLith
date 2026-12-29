using System.Globalization;
using System.Text;
using Gandrius.Domain.Grammar;
using Gandrius.Domain.Grammar.Adjectives;
using Gandrius.Domain.Grammar.Nouns;
using Gandrius.Domain.Grammar.Verbs;
using Xunit.Abstractions;

namespace Gandrius.Domain.Tests.Grammar;

/// <summary>
/// Compares the rules with every noun, adjective and verb in UniMorph Lithuanian. The differences must be exactly the
/// accepted ones, so a rule that gets better has to take its line out of the list too.
/// </summary>
public class UniMorphTests(ITestOutputHelper output)
{
    [Fact]
    public void NounsMatch() => AssertMatches("noun", expectedMatches: 13262, expectedComparisons: 13347, CompareNouns());

    [Fact]
    public void AdjectivesMatch() =>
        AssertMatches("adjective", expectedMatches: 4388, expectedComparisons: 4424, CompareAdjectives("POS", Degree.Positive));

    [Fact]
    public void ComparativesMatch() =>
        AssertMatches("comparative", expectedMatches: 2016, expectedComparisons: 2016, CompareAdjectives("CMPR", Degree.Comparative));

    [Fact]
    public void SuperlativesMatch() =>
        AssertMatches("superlative", expectedMatches: 1992, expectedComparisons: 2016, CompareAdjectives("SPRL", Degree.Superlative));

    [Fact]
    public void VerbsMatch() => AssertMatches("verb", expectedMatches: 7680, expectedComparisons: 7689, CompareVerbs());

    private static IEnumerable<Comparison> CompareNouns()
    {
        foreach (Word word in ReadWords("N"))
        {
            // The genitive -ies tells feminine akis from masculine brolis
            Gender? gender = word.Has("N;GEN;SG", form => form.EndsWith("ies", StringComparison.Ordinal)) ? Gender.Feminine : null;
            if (!Noun.Decline(word.Lemma, gender).TryGet(out Noun? noun, out GrammarError? error))
            {
                yield return Comparison.Refused(word.Lemma, error);
                continue;
            }

            foreach ((string tag, IReadOnlyList<string> accepted) in word.Forms)
            {
                string[] features = tag.Split(';');
                string? ours = noun.In(ParseNumber(features[2]))?[ParseCase(features[1])!.Value];
                yield return new Comparison(word.Lemma, tag, accepted, ours ?? string.Empty);
            }
        }
    }

    private static IEnumerable<Comparison> CompareAdjectives(string degreeTag, Degree degree)
    {
        foreach (Word word in ReadWords("ADJ"))
        {
            if (!Adjective.Decline(word.Lemma).TryGet(out Adjective? adjective, out GrammarError? error))
            {
                yield return Comparison.Refused(word.Lemma, error);
                continue;
            }

            foreach ((string tag, IReadOnlyList<string> accepted) in word.Forms)
            {
                if (tag.Split(';') is [_, var caseTag, var number, var gender, var tagOfDegree]
                    && tagOfDegree == degreeTag
                    && ParseCase(caseTag) is { } grammaticalCase)
                {
                    CaseForms ours = adjective.To(degree).In(gender is "MASC" ? Gender.Masculine : Gender.Feminine, ParseNumber(number));
                    yield return new Comparison(word.Lemma, tag, accepted, ours[grammaticalCase]);
                }
            }
        }
    }

    private static IEnumerable<Comparison> CompareVerbs()
    {
        foreach (Word word in ReadWords("V"))
        {
            var parts = new PrincipalParts(word.Lemma, word.Forms["V;3;SG;PRS;IND"][0], word.Forms["V;3;SG;PST;IND"][0]);
            if (!Verb.Conjugate(parts).TryGet(out Verb? verb, out GrammarError? error))
            {
                yield return Comparison.Refused(word.Lemma, error);
                continue;
            }

            foreach ((string tag, IReadOnlyList<string> accepted) in word.Forms)
            {
                // UniMorph builds third person commands with a separate word, tegul, which the course doesn't teach
                if (tag.Split(';') is [_, var person, var number, .. var tenseTags]
                    && ParseTense(string.Join(';', tenseTags)) is { } tense
                    && (tense, person) is not (Tense.Imperative, "3"))
                {
                    yield return new Comparison(word.Lemma, tag, accepted, verb[tense][ParsePerson(person, number)] ?? string.Empty);
                }
            }
        }
    }

    private void AssertMatches(string kind, int expectedMatches, int expectedComparisons, IEnumerable<Comparison> comparisons)
    {
        Comparison[] all = [.. comparisons];
        Comparison[] differences = [.. all.Where(comparison => !comparison.Matches)];
        int compared = all.Count(comparison => !comparison.IsRefusal);
        int matches = all.Count(comparison => comparison.Matches);
        output.WriteLine($"{kind}: {matches}/{compared} ({(100.0 * matches / compared).ToString("F2", CultureInfo.InvariantCulture)}%)");

        Assert.Equal(ReadAcceptedDifferences(kind), differences.Select(difference => $"{kind}\t{difference}").Order(StringComparer.Ordinal));
        Assert.Equal((expectedMatches, expectedComparisons), (matches, compared));
    }

    private static IEnumerable<string> ReadAcceptedDifferences(string kind) =>
        TestData.ReadLines("unimorph-accepted-differences.tsv")
            .Where(line => line.StartsWith(kind + '\t', StringComparison.Ordinal))
            .Order(StringComparer.Ordinal);

    private static IEnumerable<Word> ReadWords(string partOfSpeech) =>
        from line in TestData.ReadLines("unimorph-lit.tsv")
        let columns = line.Split('\t')
        where columns.Length is 3 && !columns[0].Any(char.IsWhiteSpace) && columns[2].StartsWith(partOfSpeech + ';', StringComparison.Ordinal)
        group (Form: RemoveStressMarks(columns[1]), Tag: columns[2].Trim()) by RemoveStressMarks(columns[0]) into word
        select new Word(
            word.Key,
            word.GroupBy(row => row.Tag, row => row.Form).ToDictionary(tag => tag.Key, IReadOnlyList<string> (tag) => [.. tag.Distinct()]));

    /// <summary>Removes the grave, acute and tilde that mark stress, and the dot that i and j keep under them.</summary>
    private static string RemoveStressMarks(string text)
    {
        const char grave = '\u0300', acute = '\u0301', tilde = '\u0303', dotAbove = '\u0307', ogonek = '\u0328';
        var bare = new StringBuilder();
        foreach (char character in text.Normalize(NormalizationForm.FormD))
        {
            bool isStress = character is grave or acute or tilde;
            bool isExtraDot = character is dotAbove && bare.ToString().TrimEnd(ogonek) is [.., 'i' or 'j' or 'I' or 'J'];
            if (!isStress && !isExtraDot)
            {
                bare.Append(character);
            }
        }

        return bare.ToString().Normalize(NormalizationForm.FormC);
    }

    private static GrammaticalNumber ParseNumber(string tag) => tag is "SG" ? GrammaticalNumber.Singular : GrammaticalNumber.Plural;

    private static GrammaticalCase? ParseCase(string tag) => tag switch
    {
        "NOM" => GrammaticalCase.Nominative,
        "GEN" => GrammaticalCase.Genitive,
        "DAT" => GrammaticalCase.Dative,
        "ACC" => GrammaticalCase.Accusative,
        "INST" => GrammaticalCase.Instrumental,
        "LOC" => GrammaticalCase.Locative,
        "VOC" => GrammaticalCase.Vocative,
        _ => null,
    };

    private static Tense? ParseTense(string tags) => tags switch
    {
        "PRS;IND" => Tense.Present,
        "PST;IND" => Tense.Past,
        "PST;FREQ;IND" => Tense.PastFrequentative,
        "FUT;IND" => Tense.Future,
        "IMP" => Tense.Imperative,
        "SBJV" => Tense.Conditional,
        _ => null,
    };

    private static Person ParsePerson(string person, string number) => (person, number) switch
    {
        ("1", "SG") => Person.FirstSingular,
        ("2", "SG") => Person.SecondSingular,
        ("1", _) => Person.FirstPlural,
        ("2", _) => Person.SecondPlural,
        _ => Person.Third,
    };

    /// <param name="Forms">For each UniMorph tag, the forms it accepts.</param>
    private sealed record Word(string Lemma, IReadOnlyDictionary<string, IReadOnlyList<string>> Forms)
    {
        public bool Has(string tag, Func<string, bool> predicate) => Forms.TryGetValue(tag, out var forms) && forms.Any(predicate);
    }

    private sealed record Comparison(string Lemma, string Tag, IReadOnlyList<string> Accepted, string Ours)
    {
        public bool IsRefusal => Tag is "error";

        public bool Matches => Accepted.Contains(Ours, StringComparer.Ordinal);

        public static Comparison Refused(string lemma, GrammarError error) => new(lemma, "error", [], error.Message);

        public override string ToString() => $"{Lemma}\t{Tag}\t{string.Join('/', Accepted)}\t{Ours}";
    }
}
