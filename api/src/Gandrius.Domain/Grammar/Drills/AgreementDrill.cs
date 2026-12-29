using Gandrius.Domain.Grammar.Adjectives;
using Gandrius.Domain.Grammar.Nouns;
using Gandrius.Domain.Grammar.Rules;

namespace Gandrius.Domain.Grammar.Drills;

/// <summary>Make an adjective agree with the noun that follows it.</summary>
internal static class AgreementDrill
{
    public static GrammarResult<DrillPlan> Plan(SentenceFrame frame, Gap.AdjectiveForm gap, GrammarRule rule, Lexicon lexicon)
    {
        if (rule is not GrammarRule.Agreement)
        {
            return new GrammarError.RuleDoesNotFit(rule.Name, "an adjective");
        }

        if (!lexicon.FindNoun(gap.Noun).TryGet(out Noun? noun, out GrammarError? error)
            || !Adjective.Decline(gap.Adjective).TryGet(out Adjective? adjective, out error))
        {
            return error;
        }

        if (noun.In(gap.Number)?[gap.Case] is not { } nounForm)
        {
            return new GrammarError.MissingNumber(noun.Lemma, gap.Number);
        }

        if (!frame.After.TrimStart().StartsWith(nounForm, StringComparison.OrdinalIgnoreCase))
        {
            return new GrammarError.NounNotAfterGap(nounForm);
        }

        return gap.Case is GrammaticalCase.Nominative
            ? PlanGender(adjective, noun.Gender, gap.Number, nounForm)
            : PlanCase(adjective, noun.Gender, gap, nounForm);
    }

    /// <summary>In the nominative, the mistakes to offer are the other gender and the other number.</summary>
    private static DrillPlan PlanGender(Adjective adjective, Gender gender, GrammaticalNumber number, string nounForm)
    {
        Gender otherGender = gender is Gender.Masculine ? Gender.Feminine : Gender.Masculine;
        string answer = adjective.In(gender, number).Nominative;
        return new DrillPlan(
            new NamedForm(answer, Wording.Describe(gender, number)),
            [
                new NamedForm(adjective.In(otherGender, number).Nominative, Wording.Describe(otherGender, number)),
                number is GrammaticalNumber.Singular
                    ? new NamedForm(adjective.In(gender, GrammaticalNumber.Plural).Nominative, $"{Wording.Name(gender)} plural")
                    : new NamedForm(adjective.In(gender, GrammaticalNumber.Singular).Nominative, $"{Wording.Name(gender)} singular"),
            ],
            $"{nounForm} is {Wording.Describe(gender, number)}, so {answer}.");
    }

    private static DrillPlan PlanCase(Adjective adjective, Gender gender, Gap.AdjectiveForm gap, string nounForm)
    {
        CaseForms forms = adjective.In(gender, gap.Number);
        string answer = forms[gap.Case];
        string name = Wording.Describe(gap.Case, gap.Number);
        string plainForm = adjective.In(gender, GrammaticalNumber.Singular).Nominative;
        return new DrillPlan(
            new NamedForm(answer, name),
            CommonMistakes.InsteadOf(gap.Case).Select(mistake => new NamedForm(forms[mistake], Wording.Describe(mistake, gap.Number))),
            $"{nounForm} is in the {name}, so {plainForm} changes with it: {answer}.");
    }
}
