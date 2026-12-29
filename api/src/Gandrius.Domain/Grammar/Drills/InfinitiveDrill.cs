using Gandrius.Domain.Grammar.Rules;
using Gandrius.Domain.Grammar.Verbs;

namespace Gandrius.Domain.Grammar.Drills;

/// <summary>Leave the second verb in its dictionary form: noriu eiti (I want to go).</summary>
internal static class InfinitiveDrill
{
    private static readonly string[] HelperVerbs = ["norėčiau", "norėtum", "noriu", "nori", "norime", "moku", "reikia", "galiu"];

    public static GrammarResult<DrillPlan> Plan(SentenceFrame frame, Gap.InfinitiveForm gap, GrammarRule rule, Lexicon lexicon)
    {
        if (!lexicon.FindVerb(gap.Verb).TryGet(out Verb? verb, out GrammarError? error))
        {
            return error;
        }

        // Matching the end of the word also accepts the negative: nenoriu
        string? helper = HelperVerbs.FirstOrDefault(helper => frame.WordBeforeGap.EndsWith(helper, StringComparison.Ordinal));
        if (rule is not GrammarRule.Infinitive || helper is null)
        {
            return new GrammarError.NoHelperVerb();
        }

        return new DrillPlan(
            new NamedForm(verb.Infinitive, "dictionary form"),
            [
                new NamedForm(verb.Present.Third, "jis form"),
                new NamedForm(verb.Present.FirstSingular, "aš form"),
            ],
            $"After {helper}, the second verb stays in its dictionary form: {verb.Infinitive}.");
    }
}
