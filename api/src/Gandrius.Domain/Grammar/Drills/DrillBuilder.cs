using Gandrius.Domain.Grammar.Rules;

namespace Gandrius.Domain.Grammar.Drills;

/// <summary>
/// Turns a frame such as "Šuo yra prie {lova:gen}." and its rule into a finished drill, or explains why the sentence
/// doesn't teach that rule.
/// </summary>
public sealed class DrillBuilder(Lexicon lexicon)
{
    private const int MistakeCount = 2;

    public GrammarResult<Drill> Build(DrillTemplate template)
    {
        if (!SentenceFrame.Parse(template.Frame).TryGet(out SentenceFrame? frame, out GrammarError? error))
        {
            return error;
        }

        if (RuleBook.Find(template.Rule) is not { } rule)
        {
            return new GrammarError.UnknownRule(template.Rule);
        }

        return Plan(frame, rule, template.Avoid).TryGet(out DrillPlan? plan, out error)
            ? Assemble(template.Id, frame, plan, DrillForms.AimOf(frame.Gap, rule))
            : error;
    }

    private GrammarResult<DrillPlan> Plan(SentenceFrame frame, GrammarRule rule, IReadOnlyCollection<GrammaticalCase> avoid) => frame.Gap switch
    {
        Gap.InfinitiveForm gap => InfinitiveDrill.Plan(frame, gap, rule, lexicon),
        Gap.VerbForm gap => VerbDrill.Plan(frame, gap, rule, lexicon),
        Gap.NounForm gap => CaseDrill.Plan(frame, gap, rule, avoid, lexicon),
        Gap.AdjectiveForm gap => AgreementDrill.Plan(frame, gap, rule, lexicon),
        Gap.ComparedForm gap => ComparisonDrill.Plan(frame, gap, rule, lexicon),
        _ => throw new InvalidOperationException($"No drill for {frame.Gap}"),
    };

    private static GrammarResult<Drill> Assemble(string id, SentenceFrame frame, DrillPlan plan, DrillAim? aim)
    {
        // The answer comes first, so a mistake that looks the same as the answer is dropped
        (string Word, string Name)[] choices =
        [
            .. plan.Mistakes
                .Prepend(plan.Answer)
                .Where(form => form.Word is not null)
                .Select(form => (Word: form.Word!, form.Name))
                .DistinctBy(form => form.Word, StringComparer.Ordinal)
                .Take(1 + MistakeCount)
                .Select(form => (frame.IsCapitalised ? Spelling.Capitalise(form.Word) : form.Word, form.Name)),
        ];
        if (plan.Answer.Word is null || choices.Length <= MistakeCount)
        {
            return new GrammarError.TooFewForms();
        }

        int stemLength = SharedStem.Length([.. choices.Select(choice => choice.Word)]);
        string answer = choices[0].Word;
        string text = $"{frame.Before}{answer[..stemLength]}[{answer[stemLength..]}]{frame.After}";

        int answerPosition = (int)(Hash(id) % (uint)choices.Length);
        (choices[0], choices[answerPosition]) = (choices[answerPosition], choices[0]);
        return new Drill(text, [.. choices.Select(choice => new DrillOption(choice.Word[stemLength..], choice.Name))], plan.Tip, aim);
    }

    /// <summary>
    /// Spreads the answers over the positions, but keeps each drill's options in the same order for good. That rules
    /// out <see cref="string.GetHashCode()"/>, which changes with every run.
    /// </summary>
    private static uint Hash(string id) => id.Aggregate(7u, (hash, character) => unchecked((hash * 31) + character));
}
