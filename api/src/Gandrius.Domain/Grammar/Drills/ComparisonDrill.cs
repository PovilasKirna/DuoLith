using Gandrius.Domain.Grammar.Adjectives;
using Gandrius.Domain.Grammar.Nouns;
using Gandrius.Domain.Grammar.Rules;

namespace Gandrius.Domain.Grammar.Drills;

/// <summary>Compare two things, or pick out the most of all.</summary>
internal static class ComparisonDrill
{
    public static GrammarResult<DrillPlan> Plan(SentenceFrame frame, Gap.ComparedForm gap, GrammarRule rule, Lexicon lexicon)
    {
        if (!lexicon.FindNoun(gap.Noun).TryGet(out Noun? noun, out GrammarError? error)
            || !Adjective.Decline(gap.Adjective).TryGet(out Adjective? adjective, out error))
        {
            return error;
        }

        if (rule is not GrammarRule.Comparison comparison || comparison.Degree != gap.Degree)
        {
            return new GrammarError.WrongComparisonRule();
        }

        if (gap.Degree is Degree.Comparative && !frame.Has("už") && !frame.Has("negu"))
        {
            return new GrammarError.NothingToCompareWith();
        }

        if (noun.In(gap.Number) is not { } nounForms)
        {
            return new GrammarError.MissingNumber(noun.Lemma, gap.Number);
        }

        if (!frame.Has(nounForms.Nominative))
        {
            return new GrammarError.NounNotInSentence(gap.Noun);
        }

        NamedForm plain = Form(Degree.Positive, "plain form");
        NamedForm more = Form(Degree.Comparative, "comparing form");
        NamedForm most = Form(Degree.Superlative, "most of all");

        return gap.Degree is Degree.Comparative
            ? new DrillPlan(
                more,
                [plain, most],
                $"To compare two things, use -{ComparativeSuffix(noun.Gender, gap.Number)}: {plain.Word} becomes {more.Word}.")
            : new DrillPlan(
                most,
                [plain, more],
                $"For the most of all, use -{SuperlativeSuffix(noun.Gender, gap.Number)}: {plain.Word} becomes {most.Word}.");

        NamedForm Form(Degree degree, string name) => new(adjective.To(degree).In(noun.Gender, gap.Number).Nominative, name);
    }

    private static string ComparativeSuffix(Gender gender, GrammaticalNumber number) => (gender, number) switch
    {
        (Gender.Masculine, GrammaticalNumber.Singular) => "esnis",
        (Gender.Masculine, _) => "esni",
        (_, GrammaticalNumber.Singular) => "esnė",
        _ => "esnės",
    };

    private static string SuperlativeSuffix(Gender gender, GrammaticalNumber number) => (gender, number) switch
    {
        (Gender.Masculine, GrammaticalNumber.Singular) => "iausias",
        (Gender.Masculine, _) => "iausi",
        (_, GrammaticalNumber.Singular) => "iausia",
        _ => "iausios",
    };
}
