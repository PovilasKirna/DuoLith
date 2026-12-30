using Gandrius.Application.Course;
using Gandrius.Domain.Course;
using Gandrius.Domain.Grammar;
using Gandrius.Domain.Grammar.Drills;

namespace Gandrius.Infrastructure.Grammar;

/// <summary>Joins the course to the grammar rules and the dictionary.</summary>
internal sealed class GrammarRulesAdapter(LithuanianDictionary dictionary) : ICourseGrammar
{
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

        var result = new DrillBuilder(new Lexicon(lexicon.Verbs, lexicon.Genders))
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

    public IEnumerable<string> EntriesOf(string word) => dictionary.EntriesOf(word);
}
