namespace Gandrius.Domain.Grammar;

/// <summary>The short codes that course authors write in a frame, such as <c>gen.pl</c> or <c>fut.1sg</c>.</summary>
public static class GrammarCodes
{
    public static string Code(this GrammaticalCase grammaticalCase) => grammaticalCase switch
    {
        GrammaticalCase.Nominative => "nom",
        GrammaticalCase.Genitive => "gen",
        GrammaticalCase.Dative => "dat",
        GrammaticalCase.Accusative => "acc",
        GrammaticalCase.Instrumental => "ins",
        GrammaticalCase.Locative => "loc",
        GrammaticalCase.Vocative => "voc",
        _ => throw new ArgumentOutOfRangeException(nameof(grammaticalCase)),
    };

    public static string Code(this GrammaticalNumber number) => number switch
    {
        GrammaticalNumber.Singular => "sg",
        GrammaticalNumber.Plural => "pl",
        _ => throw new ArgumentOutOfRangeException(nameof(number)),
    };

    public static string Code(this Person person) => person switch
    {
        Person.FirstSingular => "1sg",
        Person.SecondSingular => "2sg",
        Person.Third => "3",
        Person.FirstPlural => "1pl",
        Person.SecondPlural => "2pl",
        _ => throw new ArgumentOutOfRangeException(nameof(person)),
    };

    public static string Code(this Tense tense) => tense switch
    {
        Tense.Present => "prs",
        Tense.Past => "pst",
        Tense.Future => "fut",
        Tense.PastFrequentative => "frq",
        Tense.Imperative => "imp",
        Tense.Conditional => "cnd",
        _ => throw new ArgumentOutOfRangeException(nameof(tense)),
    };

    public static GrammaticalCase? ParseCase(string code) => Find<GrammaticalCase>(code, Code);

    public static GrammaticalNumber? ParseNumber(string code) => Find<GrammaticalNumber>(code, Code);

    public static Person? ParsePerson(string code) => Find<Person>(code, Code);

    public static Tense? ParseTense(string code) => Find<Tense>(code, Code);

    private static T? Find<T>(string code, Func<T, string> codeOf)
        where T : struct, Enum
    {
        foreach (T value in Enum.GetValues<T>())
        {
            if (string.Equals(codeOf(value), code, StringComparison.Ordinal))
            {
                return value;
            }
        }

        return null;
    }
}
