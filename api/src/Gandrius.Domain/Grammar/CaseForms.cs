namespace Gandrius.Domain.Grammar;

/// <summary>A word in all seven cases.</summary>
public sealed record CaseForms(
    string Nominative,
    string Genitive,
    string Dative,
    string Accusative,
    string Instrumental,
    string Locative,
    string Vocative)
{
    public IEnumerable<string> All => Enum.GetValues<GrammaticalCase>().Select(grammaticalCase => this[grammaticalCase]);

    public string this[GrammaticalCase grammaticalCase] => grammaticalCase switch
    {
        GrammaticalCase.Nominative => Nominative,
        GrammaticalCase.Genitive => Genitive,
        GrammaticalCase.Dative => Dative,
        GrammaticalCase.Accusative => Accusative,
        GrammaticalCase.Instrumental => Instrumental,
        GrammaticalCase.Locative => Locative,
        GrammaticalCase.Vocative => Vocative,
        _ => throw new ArgumentOutOfRangeException(nameof(grammaticalCase)),
    };
}
