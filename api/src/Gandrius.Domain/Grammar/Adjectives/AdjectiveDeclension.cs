using Gandrius.Domain.Grammar.Nouns;

namespace Gandrius.Domain.Grammar.Adjectives;

/// <summary>
/// Chooses the endings for an adjective. There are three patterns: geras and gera, gražus and graži, medinis and
/// medinė. The feminine takes noun endings throughout. The masculine has some of its own, such as the dative geram
/// where a noun has vyrui.
/// Columns: nominative, genitive, dative, accusative, instrumental, locative, vocative.
/// </summary>
internal static class AdjectiveDeclension
{
    private static readonly CaseEndings As = CaseEndings.Of("as o am ą u ame as");
    private static readonly CaseEndings Ias = As.Softened();
    private static readonly CaseEndings Us = CaseEndings.Of("us aus ~am ų ~u ~ame us");
    private static readonly CaseEndings Is = CaseEndings.Of("is ~o ~am į ~u ~ame is");

    private static readonly CaseEndings PluralI = CaseEndings.Of("i ų iems us ais uose i");
    private static readonly CaseEndings PluralSoftI = CaseEndings.Of("i ~ų iems ~us ~ais ~uose i");
    private static readonly CaseEndings PluralŪs = CaseEndings.Of("ūs ~ų iems ~us ~ais ~uose ūs");

    public static Adjective? Decline(string lemma) => lemma switch
    {
        [.. var stem, 'i', 'a', 's'] => DeclineIas(lemma, Spelling.Harden(stem)),
        [.. var stem, 'a', 's'] => new Adjective(
            lemma,
            new AdjectiveForms(As.On(stem), PluralI.On(stem)),
            new AdjectiveForms(NounEndings.A.On(stem), NounEndings.PluralOs.On(stem))),
        [.. var stem, 'u', 's'] => new Adjective(
            lemma,
            new AdjectiveForms(Us.On(stem), PluralŪs.On(stem)),
            new AdjectiveForms(NounEndings.I.On(stem), NounEndings.PluralSoftOs.On(stem))),

        // Didelis has the plural dideli, as comparatives do. Other adjectives in -is have -iai: mediniai
        "didelis" => DeclineIs(lemma, "didel", PluralSoftI),
        [.. var stem, 'e', 's', 'n', 'i', 's'] => DeclineIs(lemma, stem + "esn", PluralSoftI),
        [.. var stem, 'i', 's'] => DeclineIs(lemma, stem, NounEndings.PluralSoftAi),
        _ => null,
    };

    public static Adjective Comparative(string lemma)
    {
        string stem = ComparisonStem(lemma) + "esn";
        return DeclineIs(stem + "is", stem, PluralSoftI);
    }

    public static Adjective Superlative(string lemma)
    {
        string stem = Spelling.Soften(ComparisonStem(lemma)) + "aus";
        return DeclineIas(stem + "ias", stem);
    }

    private static Adjective DeclineIas(string lemma, string stem) => new(
        lemma,
        new AdjectiveForms(Ias.On(stem), PluralSoftI.On(stem)),
        new AdjectiveForms(NounEndings.A.Softened().On(stem), NounEndings.PluralSoftOs.On(stem)));

    private static Adjective DeclineIs(string lemma, string stem, CaseEndings masculinePlural) => new(
        lemma,
        new AdjectiveForms(Is.On(stem), masculinePlural.On(stem)),
        new AdjectiveForms(NounEndings.Ė.On(stem), NounEndings.PluralĖs.On(stem)));

    private static string ComparisonStem(string lemma) => lemma switch
    {
        "didelis" => "did",
        [.. var stem, 'i', 'a', 's'] => Spelling.Harden(stem),
        _ => lemma[..^2],
    };
}
