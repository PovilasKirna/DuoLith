using System.Runtime.CompilerServices;
using Gandrius.Application.Course;
using Gandrius.Domain.Course;
using Gandrius.Domain.Grammar;
using Gandrius.Domain.Grammar.Drills;
using Gandrius.Domain.Grammar.Rules;

namespace Gandrius.Infrastructure.Grammar;

/// <summary>Joins the course to the grammar rules and the dictionary.</summary>
internal sealed class GrammarRulesAdapter(LithuanianDictionary dictionary) : ICourseGrammar
{
    // All drills of a course come with the same one, and making it takes longer than a drill.
    private readonly ConditionalWeakTable<CourseLexicon, DrillBuilder> _builders = [];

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

        var result = _builders
            .GetValue(lexicon, words => new DrillBuilder(new Lexicon(words.Verbs, words.Genders)))
            .Build(new DrillTemplate(lineId, drill.Frame, drill.Rule, avoid));
        return result.TryGet(out var built, out var error)
            ? DrillExpansion.Done(new WrittenDrill(
                built.Text,
                drill.Translation,
                [.. built.Options.Select(option => new Domain.Course.DrillOption(option.Ending, option.Name))],
                built.Tip))
            : DrillExpansion.Refused(error.Message);
    }

    public bool IsWord(string word) => dictionary.Has(word);

    public IEnumerable<string> SimilarTo(string word) => dictionary.SimilarTo(word);

    public IEnumerable<string> EntriesOf(string word) => dictionary.EntriesOf(word);
}
