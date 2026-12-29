namespace Gandrius.Domain.Grammar.Adjectives;

/// <summary>An adjective in both genders and every case, so that it can agree with any noun.</summary>
public sealed record Adjective(string Lemma, AdjectiveForms Masculine, AdjectiveForms Feminine)
{
    /// <summary>Works out every form from the masculine nominative singular.</summary>
    public static GrammarResult<Adjective> Decline(string lemma)
    {
        lemma = Spelling.Compose(lemma);
        return AdjectiveDeclension.Decline(lemma) is { } adjective ? adjective : new GrammarError.NoAdjectiveRule(lemma);
    }

    public CaseForms In(Gender gender, GrammaticalNumber number)
    {
        AdjectiveForms forms = gender is Gender.Masculine ? Masculine : Feminine;
        return number is GrammaticalNumber.Singular ? forms.Singular : forms.Plural;
    }

    /// <summary>The adjective that compares: from geras, geresnis (better) or geriausias (best).</summary>
    public Adjective To(Degree degree) => degree switch
    {
        Degree.Positive => this,
        Degree.Comparative => AdjectiveDeclension.Comparative(Lemma),
        Degree.Superlative => AdjectiveDeclension.Superlative(Lemma),
        _ => throw new ArgumentOutOfRangeException(nameof(degree)),
    };
}
