namespace Gandrius.Domain.Grammar.Drills;

/// <summary>What learners see the forms called.</summary>
internal static class Wording
{
    public static string Describe(GrammaticalCase grammaticalCase, GrammaticalNumber number) => Name(grammaticalCase) + PluralSuffix(number);

    public static string Describe(Gender gender, GrammaticalNumber number) => Name(gender) + PluralSuffix(number);

    public static string Name(Gender gender) => gender is Gender.Masculine ? "masculine" : "feminine";

    public static string Name(Tense tense) => tense switch
    {
        Tense.Present => "present",
        Tense.Past => "past",
        Tense.Future => "future",
        Tense.PastFrequentative => "used to",
        Tense.Imperative => "command",
        Tense.Conditional => "would",
        _ => throw new ArgumentOutOfRangeException(nameof(tense)),
    };

    public static string Pronoun(Person person) => person switch
    {
        Person.FirstSingular => "aš",
        Person.SecondSingular => "tu",
        Person.Third => "jis, ji and jie",
        Person.FirstPlural => "mes",
        Person.SecondPlural => "jūs",
        _ => throw new ArgumentOutOfRangeException(nameof(person)),
    };

    public static string EnglishPronoun(Person person) => person switch
    {
        Person.FirstSingular => "I",
        Person.SecondSingular => "you",
        Person.Third => "he, she and they",
        Person.FirstPlural => "we",
        Person.SecondPlural => "you all",
        _ => throw new ArgumentOutOfRangeException(nameof(person)),
    };

    private static string Name(GrammaticalCase grammaticalCase) => grammaticalCase switch
    {
        GrammaticalCase.Nominative => "nominative",
        GrammaticalCase.Genitive => "genitive",
        GrammaticalCase.Dative => "dative",
        GrammaticalCase.Accusative => "accusative",
        GrammaticalCase.Instrumental => "instrumental",
        GrammaticalCase.Locative => "locative",
        GrammaticalCase.Vocative => "calling form",
        _ => throw new ArgumentOutOfRangeException(nameof(grammaticalCase)),
    };

    private static string PluralSuffix(GrammaticalNumber number) => number is GrammaticalNumber.Plural ? " plural" : string.Empty;
}
