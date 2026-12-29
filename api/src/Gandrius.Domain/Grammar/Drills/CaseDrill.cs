using Gandrius.Domain.Grammar.Nouns;
using Gandrius.Domain.Grammar.Rules;
using Gandrius.Domain.Grammar.Verbs;

namespace Gandrius.Domain.Grammar.Drills;

/// <summary>Put a noun in the case that another word, or the meaning, asks for.</summary>
internal static class CaseDrill
{
    public static GrammarResult<DrillPlan> Plan(
        SentenceFrame frame,
        Gap.NounForm gap,
        GrammarRule rule,
        IReadOnlyCollection<GrammaticalCase> avoid,
        Lexicon lexicon)
    {
        if (!lexicon.FindNoun(gap.Noun).TryGet(out Noun? noun, out GrammarError? error))
        {
            return error;
        }

        if (rule is not GrammarRule.Government government)
        {
            return new GrammarError.RuleDoesNotFit(rule.Name, gap.Case.Code());
        }

        if (government.Case != gap.Case)
        {
            return new GrammarError.WrongCase(rule.Name, government.Case, gap.Case);
        }

        if (noun.In(gap.Number) is not { } forms)
        {
            return new GrammarError.MissingNumber(noun.Lemma, gap.Number);
        }

        if (FindMissingCue(frame, gap, government, lexicon) is { } missing)
        {
            return missing;
        }

        return government.Cue is Cue.SmallNumber ? PlanAfterSmallNumber(noun, government) : PlanCase(noun, forms, gap, government, avoid);
    }

    private static GrammarError? FindMissingCue(SentenceFrame frame, Gap.NounForm gap, GrammarRule.Government rule, Lexicon lexicon)
    {
        switch (rule.Cue)
        {
            case Cue.WordBefore(var word) when frame.WordBeforeGap != word:
                return new GrammarError.WordNotBeforeGap(word);

            case Cue.SmallNumber or Cue.LargeNumber when gap.Number is not GrammaticalNumber.Plural:
                return new GrammarError.NeedsPlural();

            case Cue.SmallNumber when !NumberWords.EndInSmall(frame.WordsBeforeGap):
                return new GrammarError.NoNumberBeforeGap("from two to nine");

            case Cue.LargeNumber when !NumberWords.EndInLarge(frame.WordsBeforeGap):
                return new GrammarError.NoNumberBeforeGap("such as dešimt or daug");

            case Cue.VerbForm(var infinitive, var isNegated):
                if (!lexicon.FindVerb(infinitive).TryGet(out Verb? verb, out GrammarError? error))
                {
                    return error;
                }

                string prefix = isNegated ? "ne" : string.Empty;
                return verb.AllForms.Any(form => frame.Has(prefix + form)) ? null : new GrammarError.VerbNotInSentence(rule.Name);

            default:
                return null;
        }
    }

    private static DrillPlan PlanCase(
        Noun noun,
        CaseForms forms,
        Gap.NounForm gap,
        GrammarRule.Government rule,
        IReadOnlyCollection<GrammaticalCase> avoid)
    {
        string answer = forms[gap.Case];
        return new DrillPlan(
            new NamedForm(answer, Wording.Describe(gap.Case, gap.Number)),
            CommonMistakes.InsteadOf(gap.Case)
                .Except(avoid)
                .Select(mistake => new NamedForm(forms[mistake], Wording.Describe(mistake, gap.Number))),
            Tip(rule, noun, forms.Nominative, answer));
    }

    /// <summary>After two to nine the noun keeps its case, so the mistakes are the singular and other plurals.</summary>
    private static GrammarResult<DrillPlan> PlanAfterSmallNumber(Noun noun, GrammarRule.Government rule)
    {
        if (noun.Singular is not { } singular)
        {
            return new GrammarError.MissingNumber(noun.Lemma, GrammaticalNumber.Singular);
        }

        string answer = noun.Plural.Nominative;
        return new DrillPlan(
            new NamedForm(answer, "plural"),
            [
                new NamedForm(singular.Nominative, "singular"),
                new NamedForm(noun.Plural.Accusative, "accusative plural"),
                new NamedForm(noun.Plural.Genitive, "genitive plural"),
            ],
            Tip(rule, noun, singular.Nominative, answer));
    }

    private static string Tip(GrammarRule.Government rule, Noun noun, string from, string to)
    {
        string change = from == to ? $"{to} doesn’t change" : $"{from} becomes {to}";
        return $"{rule.Reason}: {change}{ExplainSoftening(noun.Lemma, from, to)}.";
    }

    private static string ExplainSoftening(string lemma, string from, string to)
    {
        string stem = lemma switch
        {
            [.. var start, 'i' or 'y', 's'] => start,
            [.. var start, 'ė'] => start,
            _ => string.Empty,
        };
        string softStem = Spelling.Soften(stem);
        bool softens = to.StartsWith(softStem, StringComparison.Ordinal) && !from.StartsWith(softStem, StringComparison.Ordinal);
        return stem switch
        {
            [.., 't'] when softens => ", and t turns into č",
            [.., 'd'] when softens => ", and d turns into dž",
            _ => string.Empty,
        };
    }
}
