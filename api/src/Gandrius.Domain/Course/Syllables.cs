namespace Gandrius.Domain.Course;

/// <summary>How a word is said, part by part.</summary>
/// <param name="Parts">In small letters: "šy", "krep", "šis".</param>
/// <param name="Louder">Which of them is said louder, from 0. The writing doesn't show it.</param>
public sealed record Syllables(IReadOnlyList<string> Parts, int Louder)
{
    /// <summary>Reads "šy-KREP-šis", or gives null unless exactly one part is in capitals.</summary>
    public static Syllables? Read(string text)
    {
        var parts = text.Normalize().Split('-');
        var louder = parts.Index().Where(part => part.Item.Length > 0 && part.Item.All(char.IsUpper)).Select(part => part.Index).ToList();
        return louder is [var only] && parts.All(part => part.Length > 0)
            ? new Syllables([.. parts.Select(part => part.ToLowerInvariant())], only)
            : null;
    }

    /// <param name="text">Null when nobody has said them yet, and then nothing is wrong.</param>
    public static IEnumerable<string> FindProblems(string? text, string word)
    {
        if (text is null)
        {
            yield break;
        }

        if (Read(text) is not var (parts, _))
        {
            yield return "needs exactly one louder syllable in capitals, such as ka-VA";
        }
        else if (!string.Equals(string.Concat(parts), word.Normalize(), StringComparison.OrdinalIgnoreCase))
        {
            yield return $"its syllables make {string.Concat(parts)}";
        }
    }
}
