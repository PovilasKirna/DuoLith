namespace Gandrius.Domain.Grammar.Verbs;

/// <summary>
/// Adds the reflexive particle -si to a verb: kelti (to lift), keltis (to get up). An ending that was shortened long
/// ago gets its old vowel back before the particle: keliu, keliuosi; keli, keliesi; keliame, keliamės.
/// </summary>
internal static class ReflexiveVerb
{
    public static Verb From(Verb plain) => new(
        plain.Infinitive + "s",
        MakeReflexive(plain.Present),
        MakeReflexive(plain.Past),
        MakeReflexive(plain.Future) with { Third = plain.Future.Third + "is" },
        MakeReflexive(plain.PastFrequentative),
        MakeReflexive(plain.Imperative) with { SecondSingular = plain.Imperative.SecondSingular + "is" },
        MakeReflexive(plain.Conditional) with { SecondSingular = plain.Conditional.SecondSingular + "eisi" });

    private static PersonForms MakeReflexive(PersonForms plain) => new(
        plain.FirstSingular is { } first ? AfterSingular(first) : null,
        AfterSingular(plain.SecondSingular),
        plain.Third is { } third ? third + "si" : null,
        AfterPlural(plain.FirstPlural),
        AfterPlural(plain.SecondPlural));

    private static string AfterSingular(string form) => form switch
    {
        [.., 'a', 'u'] => form + "si",
        [.., 'a' or 'e', 'i'] => form + "si",
        [.. var start, 'u'] => start + "uosi",
        [.. var start, 'i'] => start + "iesi",
        _ => form + "si",
    };

    private static string AfterPlural(string form) => form[..^1] + "ės";
}
