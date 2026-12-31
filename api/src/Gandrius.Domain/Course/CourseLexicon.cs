using Gandrius.Domain.Grammar;
using Gandrius.Domain.Grammar.Verbs;

namespace Gandrius.Domain.Course;

/// <summary>What the course has to tell the grammar rules and the dictionary about its words.</summary>
/// <param name="Genders">Nouns whose gender doesn't follow the ending.</param>
/// <param name="CheckedByHand">Right words that the dictionary doesn't have.</param>
/// <param name="Adjectives">In the masculine. Nothing in the spelling tells senas (old) from namas (house).</param>
public sealed record CourseLexicon(
    IReadOnlyList<PrincipalParts> Verbs,
    IReadOnlyDictionary<string, Gender> Genders,
    IReadOnlyList<string> CheckedByHand,
    IReadOnlyList<string>? Adjectives = null)
{
    public IReadOnlyList<string> Adjectives { get; init; } = Adjectives ?? [];

    public static CourseLexicon Empty { get; } = new([], new Dictionary<string, Gender>(), []);
}
