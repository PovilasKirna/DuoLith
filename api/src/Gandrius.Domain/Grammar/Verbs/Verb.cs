namespace Gandrius.Domain.Grammar.Verbs;

/// <summary>A verb in every person and tense.</summary>
public sealed record Verb(
    string Infinitive,
    PersonForms Present,
    PersonForms Past,
    PersonForms Future,
    PersonForms PastFrequentative,
    PersonForms Imperative,
    PersonForms Conditional)
{
    public PersonForms this[Tense tense] => tense switch
    {
        Tense.Present => Present,
        Tense.Past => Past,
        Tense.Future => Future,
        Tense.PastFrequentative => PastFrequentative,
        Tense.Imperative => Imperative,
        Tense.Conditional => Conditional,
        _ => throw new ArgumentOutOfRangeException(nameof(tense)),
    };

    public IEnumerable<string> AllForms => Enum.GetValues<Tense>().SelectMany(tense => this[tense].All).Prepend(Infinitive);

    /// <summary>A form with "ne" in front, which merges with a first e or ė: eina, neina; ėjo, nėjo.</summary>
    public static string Negate(string form) => form switch
    {
        "yra" => "nėra",
        ['e' or 'ė', ..] => "n" + form,
        _ => "ne" + form,
    };

    /// <summary>
    /// The negative of a reflexive verb, from a form without its -si. That moves to the front: moko, mokosi, nesimoko.
    /// </summary>
    public static string NegateReflexive(string plainForm) => "nesi" + plainForm;

    public static GrammarResult<Verb> Conjugate(PrincipalParts parts)
    {
        var composed = new PrincipalParts(
            Spelling.Compose(parts.Infinitive),
            Spelling.Compose(parts.Present),
            Spelling.Compose(parts.Past));
        return VerbConjugation.Conjugate(composed) is { } verb ? verb : new GrammarError.NoConjugation(composed.Infinitive);
    }
}
