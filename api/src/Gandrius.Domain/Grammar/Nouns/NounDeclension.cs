using static Gandrius.Domain.Grammar.Nouns.NounEndings;

namespace Gandrius.Domain.Grammar.Nouns;

/// <summary>
/// Chooses the endings for a noun. The nominative ending decides almost everything: -as, -is, -ys and -us are
/// masculine, -a and -ė are feminine. <see cref="NounClasses"/> lists the nouns that don't follow this.
/// </summary>
internal static class NounDeclension
{
    public static Gender InferGender(string lemma) => lemma switch
    {
        _ when NounClasses.PluralOnly.Contains(lemma) => lemma is [.., 'a', 'i'] or [.., 'ū', 's'] ? Gender.Masculine : Gender.Feminine,
        _ when NounClasses.FeminineIs.Contains(lemma) => Gender.Feminine,
        "sesuo" or "marti" or "pati" => Gender.Feminine,
        [.., 'a' or 'ė'] => Gender.Feminine,
        _ => Gender.Masculine,
    };

    public static Noun? Decline(string lemma, Gender gender)
    {
        if (NounClasses.PluralOnly.Contains(lemma))
        {
            return PluralOnly(lemma) is { } plural ? new Noun(lemma, gender, null, plural) : null;
        }

        return Forms(lemma, gender) is var (singular, bothPlural) ? new Noun(lemma, gender, singular, bothPlural) : null;
    }

    public static Noun? DeclinePlural(string plural) => PluralOnly(plural) is { } forms
        ? new Noun(plural, plural is [.., 'o' or 'ė', 's'] ? Gender.Feminine : Gender.Masculine, null, forms)
        : null;

    private static (CaseForms Singular, CaseForms Plural)? Forms(string lemma, Gender gender) => lemma switch
    {
        // Irregular nouns, some with another stem in the plural
        "žmogus" => (Us.On("žmog"), PluralĖs.On("žmon")),
        "mėnuo" => (Mėnuo.On("mėn"), PluralSoftAi.On("mėnes")),
        "šuo" => (Šuo.On("š"), PluralYsHardGenitive.On("šun")),
        "sesuo" => (Sesuo.On("ses"), PluralYsHardGenitive.On("seser")),
        "duktė" => (Duktė.On("dukt"), PluralYsHardGenitive.On("dukter")),
        "marti" => (I.On("mart"), PluralSoftOs.On("mart")),
        "pati" => (I.On("pat"), PluralSoftOs.On("pat")),

        [.. var stem, 'u', 'o'] => (Akmuo.On(stem), PluralYsHardGenitive.On(stem + "en")),

        [.. var stem, 'i', 'a', 's'] => (Ias.On(Spelling.Harden(stem)), PluralSoftAi.On(Spelling.Harden(stem))),
        [.. var stem, 'a', 's'] => (AsEndings(lemma, stem).On(stem), PluralAi.On(stem)),

        [.. var stem, 'i', 's'] when gender is Gender.Feminine => (IsIesFeminine.On(stem), PluralYsEndings(lemma).On(stem)),
        [.. var stem, 'i', 's'] when NounClasses.MasculineIsIes.Contains(lemma) => (IsIesMasculine.On(stem), PluralYsEndings(lemma).On(stem)),
        [.. var stem, 'i', 's'] => (Is.On(stem), PluralSoftAi.On(stem)),
        [.. var stem, 'y', 's'] => (Ys.On(stem), PluralSoftAi.On(stem)),

        // After a soft consonant the plural is like that of brolis: skaičius, skaičiai, but sūnus, sūnūs
        [.. var stem, 'u', 's'] => (Us.On(stem), (stem is [.., 'i' or 'j'] ? PluralAi : PluralŪs).On(stem)),

        [.. var stem, 'a'] => (A.On(stem), PluralOs.On(stem)),
        [.. var stem, 'ė'] => (Ė.On(stem), PluralĖs.On(stem)),
        _ => null,
    };

    private static CaseForms? PluralOnly(string lemma) => lemma switch
    {
        [.. var stem, 'a', 'i'] => PluralAi.On(stem),
        [.. var stem, 'ū', 's'] => PluralŪs.On(stem),
        [.. var stem, 'o', 's'] => PluralOs.On(stem),
        [.. var stem, 'ė', 's'] => PluralĖs.On(stem),
        [.. var stem, 'y', 's'] => PluralYsEndings(lemma).On(stem),
        _ => null,
    };

    private static CaseEndings AsEndings(string lemma, string stem) =>
        NounClasses.FirstNames.Contains(lemma) ? AsInFirstName
        : stem is [.., 'j'] ? AsAfterJ
        : As;

    private static CaseEndings PluralYsEndings(string lemma) =>
        NounClasses.HardGenitivePlural.Contains(lemma) ? PluralYsHardGenitive : PluralYs;
}
