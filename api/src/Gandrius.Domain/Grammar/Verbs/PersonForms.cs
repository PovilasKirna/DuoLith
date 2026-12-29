namespace Gandrius.Domain.Grammar.Verbs;

/// <summary>A verb in one tense, for each person. Nobody can be commanded in the first person singular or the third.</summary>
public sealed record PersonForms(
    string? FirstSingular,
    string SecondSingular,
    string? Third,
    string FirstPlural,
    string SecondPlural)
{
    public string? this[Person person] => person switch
    {
        Person.FirstSingular => FirstSingular,
        Person.SecondSingular => SecondSingular,
        Person.Third => Third,
        Person.FirstPlural => FirstPlural,
        Person.SecondPlural => SecondPlural,
        _ => throw new ArgumentOutOfRangeException(nameof(person)),
    };

    public IEnumerable<string> All => Enum.GetValues<Person>().Select(person => this[person]).OfType<string>();

    /// <summary>In most tenses, "we" and "you all" add -me and -te to the third person: eina, einame, einate.</summary>
    internal static PersonForms PluralFromThird(string firstSingular, string secondSingular, string third) =>
        new(firstSingular, secondSingular, third, third + "me", third + "te");
}
