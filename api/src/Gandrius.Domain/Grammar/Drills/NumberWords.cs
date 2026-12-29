namespace Gandrius.Domain.Grammar.Drills;

/// <summary>The words that decide whether the noun after them stays in the nominative plural or goes in the genitive.</summary>
internal static class NumberWords
{
    /// <summary>Two to nine, for a masculine and a feminine noun. In 22 and the like, the last word decides too.</summary>
    private static readonly HashSet<string> Small =
    [
        "du", "dvi", "abu", "abi", "trys", "keturi", "keturios", "penki", "penkios", "šeši", "šešios",
        "septyni", "septynios", "aštuoni", "aštuonios", "devyni", "devynios",
    ];

    private static readonly HashSet<string> Large =
    [
        "dešimt", "vienuolika", "dvylika", "trylika", "keturiolika", "penkiolika", "šešiolika", "septyniolika",
        "aštuoniolika", "devyniolika", "dvidešimt", "trisdešimt", "keturiasdešimt", "penkiasdešimt", "šešiasdešimt",
        "septyniasdešimt", "aštuoniasdešimt", "devyniasdešimt", "šimtas", "šimtai", "tūkstantis", "tūkstančiai",
        "daug", "nedaug", "mažai", "kiek", "tiek", "keliolika", "keliasdešimt",
    ];

    /// <summary>One takes the singular, also at the end of 21 and the like.</summary>
    private static readonly HashSet<string> One = ["vienas", "viena"];

    /// <summary>Whether the last number before the gap is from two to nine.</summary>
    public static bool EndInSmall(IReadOnlyList<string> words) => Last(words) is { } word && Small.Contains(word);

    /// <summary>Whether the last number before the gap is ten or more, or a word such as daug (many).</summary>
    public static bool EndInLarge(IReadOnlyList<string> words) => Last(words) is { } word && Large.Contains(word);

    private static string? Last(IReadOnlyList<string> words) =>
        words.LastOrDefault(word => One.Contains(word) || Small.Contains(word) || Large.Contains(word));
}
