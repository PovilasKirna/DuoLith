using System.Runtime.CompilerServices;
using Gandrius.Application.Course;
using Gandrius.Domain.Course;
using Gandrius.Domain.Grammar;
using Gandrius.Domain.Grammar.Adjectives;
using Gandrius.Domain.Grammar.Drills;
using Gandrius.Domain.Grammar.Nouns;
using Gandrius.Domain.Grammar.Rules;

namespace Gandrius.Infrastructure.Grammar;

/// <summary>Joins the course to the grammar rules and the dictionary.</summary>
internal sealed class GrammarRulesAdapter(LithuanianDictionary dictionary) : ICourseGrammar
{
    // All drills of a course come with the same one, and making it takes longer than a drill.
    private readonly ConditionalWeakTable<CourseLexicon, Lexicon> _lexicons = [];

    public IReadOnlyList<DrillRule> Rules { get; } =
        [.. RuleBook.All.Select(rule => new DrillRule(rule.Name, rule.Reason, rule.Forms))];

    public DrillExpansion Expand(string lineId, FramedDrill drill, CourseLexicon lexicon)
    {
        List<GrammaticalCase> avoid = [];
        foreach (var code in drill.Avoid)
        {
            if (GrammarCodes.ParseCase(code) is not { } grammaticalCase)
            {
                return DrillExpansion.Refused($"unknown case “{code}” to avoid");
            }

            avoid.Add(grammaticalCase);
        }

        var result = new DrillBuilder(LexiconOf(lexicon))
            .Build(new DrillTemplate(lineId, drill.Frame, drill.Rule, avoid));
        return result.TryGet(out var built, out var error)
            ? DrillExpansion.Done(new WrittenDrill(
                built.Text,
                drill.Translation,
                [.. built.Options.Select(option => new Domain.Course.DrillOption(option.Ending, option.Name))],
                built.Tip,
                drill.Syllables), built.Aim)
            : DrillExpansion.Refused(error.Message);
    }

    public TableExpansion Fill(Table table, CourseLexicon lexicon) =>
        VerbTable.Fill(table.Text, table.Form, LexiconOf(lexicon)).TryGet(out var filled, out var error)
            ? TableExpansion.Done(new FilledTable(table.Text, table.Translation, filled.Trains, filled.Forms, filled.Decoys))
            : TableExpansion.Refused(error.Message);

    public DrillForm? FormNamed(string name) => DrillForms.Named(name);

    public IReadOnlyList<WordForms> FormsOf(string text, CourseLexicon lexicon)
    {
        var last = text.LastIndexOf(' ') + 1;
        var (before, word) = (text[..last], text[last..]);
        var adjective = lexicon.Adjectives
            .Select(lemma => Adjective.Decline(lemma).Value)
            .FirstOrDefault(each => each?.Lemma == word || each?.Feminine.Singular.Nominative == word);
        if (adjective is not null)
        {
            var gender = adjective.Lemma == word ? Gender.Masculine : Gender.Feminine;
            var other = gender is Gender.Masculine ? Gender.Feminine : Gender.Masculine;
            return [.. new[] { gender, other }.Select(each => new WordForms(
                each, After(adjective.In(each, GrammaticalNumber.Singular)), After(adjective.In(each, GrammaticalNumber.Plural))))];
        }

        return (LexiconOf(lexicon).FindNoun(word).Value ?? Noun.DeclinePlural(word).Value) is { } noun
            ? [new WordForms(noun.Gender, noun.Singular is { } one ? After(one) : null, IsName(word) ? null : After(noun.Plural))]
            : [];

        // Nobody needs two Lithuanias. Christmas and Easter only have a plural.
        bool IsName(string name) => char.IsUpper(name[0]) && noun?.Singular is not null;

        CaseForms After(CaseForms forms) => forms.Select(form => before + form);
    }

    public bool IsWord(string word) => dictionary.Has(word);

    public IEnumerable<string> SimilarTo(string word) => dictionary.SimilarTo(word);

    public IEnumerable<string> EntriesOf(string word) => dictionary.EntriesOf(word);

    private Lexicon LexiconOf(CourseLexicon lexicon) =>
        _lexicons.GetValue(lexicon, words => new Lexicon(words.Verbs, words.Genders));
}
