namespace Gandrius.Domain.Course;

/// <summary>What the grammar rules can't work out from spelling alone.</summary>
/// <param name="Verbs">By infinitive.</param>
/// <param name="Genders">"m" or "f", for nouns whose gender doesn't follow the ending.</param>
/// <param name="CheckedByHand">Right words that the dictionary doesn't have.</param>
public sealed record Lexicon(
    IReadOnlyDictionary<string, VerbForms> Verbs,
    IReadOnlyDictionary<string, string> Genders,
    IReadOnlyList<string> CheckedByHand)
{
    public static Lexicon Empty { get; } =
        new(new Dictionary<string, VerbForms>(), new Dictionary<string, string>(), []);
}

/// <summary>The two forms that, with the infinitive, decide all others: skaito, skaitė.</summary>
public sealed record VerbForms(string Present, string Past);
