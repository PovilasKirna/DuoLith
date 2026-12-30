namespace Gandrius.Domain.Grammar.Nouns;

/// <summary>A noun in every case. Some nouns, such as durys (door), have no singular.</summary>
public sealed record Noun(string Lemma, Gender Gender, CaseForms? Singular, CaseForms Plural)
{
    /// <summary>The nouns that change more than their ending: šuo, šuns; žmogus, žmonės.</summary>
    public static IReadOnlyList<Noun> Irregular { get; } =
    [
        .. from lemma in (string[])["duktė", "marti", "mėnuo", "pati", "sesuo", "šuo", "žmogus"]
           select NounDeclension.Decline(lemma, NounDeclension.InferGender(lemma))!,
    ];

    public IEnumerable<string> AllForms => new[] { Singular, Plural }.OfType<CaseForms>().SelectMany(forms => forms.All);

    /// <summary>Works out every form from the dictionary form.</summary>
    /// <param name="lemma">The nominative: singular, or plural if the noun has no singular.</param>
    /// <param name="gender">Needed only when the ending misleads, as in dėdė (uncle).</param>
    public static GrammarResult<Noun> Decline(string lemma, Gender? gender = null)
    {
        lemma = Spelling.Compose(lemma);
        return NounDeclension.Decline(lemma, gender ?? NounDeclension.InferGender(lemma)) is { } noun
            ? noun
            : new GrammarError.NoDeclension(lemma);
    }

    public CaseForms? In(GrammaticalNumber number) => number is GrammaticalNumber.Singular ? Singular : Plural;
}
