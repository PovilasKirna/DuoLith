using static Gandrius.Domain.Grammar.GrammaticalCase;

namespace Gandrius.Domain.Grammar.Drills;

/// <summary>The cases learners mix up most, closest first.</summary>
internal static class CommonMistakes
{
    public static IReadOnlyList<GrammaticalCase> InsteadOf(GrammaticalCase grammaticalCase) => grammaticalCase switch
    {
        Nominative => [Genitive, Accusative, Instrumental],
        Genitive => [Nominative, Accusative, Instrumental],
        Dative => [Genitive, Accusative, Nominative],
        Accusative => [Nominative, Genitive, Instrumental],
        Instrumental => [Accusative, Genitive, Nominative],
        Locative => [Accusative, Nominative, Genitive],
        Vocative => [Nominative, Accusative, Genitive],
        _ => throw new ArgumentOutOfRangeException(nameof(grammaticalCase)),
    };
}
