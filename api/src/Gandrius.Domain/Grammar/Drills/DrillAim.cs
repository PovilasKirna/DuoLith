using Gandrius.Domain.Grammar.Rules;

namespace Gandrius.Domain.Grammar.Drills;

/// <summary>What a drill trains, so that learners can see which endings they know.</summary>
/// <param name="Use">
/// Why the form is needed: a word such as "be", a meaning such as "tool", or the person of a verb, such as "1sg". Null
/// for a drill that was written by hand.
/// </param>
public sealed record DrillAim(DrillForm Form, string? Use);

/// <summary>The cases, and the times of a verb. Would and a command count as times too.</summary>
public enum DrillForm
{
    Nominative,
    Genitive,
    Dative,
    Accusative,
    Instrumental,
    Locative,
    Vocative,
    Present,
    Past,
    Future,

    /// <summary>What used to happen again and again.</summary>
    Habit,
    Command,
    Would,
}

public static class DrillForms
{
    /// <summary>Null for a dictionary form and for a comparison, which train something else.</summary>
    internal static DrillAim? AimOf(Gap gap, GrammarRule rule) => (gap, rule) switch
    {
        (Gap.NounForm noun, GrammarRule.Government government) => new(Of(noun.Case), government.Use),
        (Gap.AdjectiveForm adjective, _) => new(Of(adjective.Case), rule.Name),
        (Gap.VerbForm verb, _) => new(Of(verb.Tense), verb.Person.Code()),
        _ => null,
    };

    /// <summary>From what learners see it called: "genitive plural", "feminine accusative" or "command to one friend".</summary>
    public static DrillForm? Named(string name)
    {
        var ofAnyGender = Enum.GetValues<Gender>().Aggregate(name, (rest, gender) => WithoutStart(rest, $"{Wording.Name(gender)} "));
        foreach (var grammaticalCase in Enum.GetValues<GrammaticalCase>())
        {
            if (Enum.GetValues<GrammaticalNumber>().Any(number => Wording.Describe(grammaticalCase, number) == ofAnyGender))
            {
                return Of(grammaticalCase);
            }
        }

        return Enum.GetValues<Tense>()
            .Where(tense => name == Wording.Name(tense) || name.StartsWith($"{Wording.Name(tense)} to ", StringComparison.Ordinal))
            .Select(tense => (DrillForm?)Of(tense))
            .FirstOrDefault();
    }

    private static string WithoutStart(string text, string start) =>
        text.StartsWith(start, StringComparison.Ordinal) ? text[start.Length..] : text;

    private static DrillForm Of(GrammaticalCase grammaticalCase) => grammaticalCase switch
    {
        GrammaticalCase.Nominative => DrillForm.Nominative,
        GrammaticalCase.Genitive => DrillForm.Genitive,
        GrammaticalCase.Dative => DrillForm.Dative,
        GrammaticalCase.Accusative => DrillForm.Accusative,
        GrammaticalCase.Instrumental => DrillForm.Instrumental,
        GrammaticalCase.Locative => DrillForm.Locative,
        GrammaticalCase.Vocative => DrillForm.Vocative,
        _ => throw new ArgumentOutOfRangeException(nameof(grammaticalCase)),
    };

    internal static DrillForm Of(Tense tense) => tense switch
    {
        Tense.Present => DrillForm.Present,
        Tense.Past => DrillForm.Past,
        Tense.Future => DrillForm.Future,
        Tense.PastFrequentative => DrillForm.Habit,
        Tense.Imperative => DrillForm.Command,
        Tense.Conditional => DrillForm.Would,
        _ => throw new ArgumentOutOfRangeException(nameof(tense)),
    };
}
