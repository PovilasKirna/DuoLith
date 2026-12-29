using System.Buffers;

namespace Gandrius.Domain.Grammar.Verbs;

/// <summary>
/// Works out a verb from its principal parts. The present and the past each grow from their own third person. All other
/// tenses grow from the infinitive without -ti.
/// </summary>
internal static class VerbConjugation
{
    private static readonly SearchValues<char> Vowels = SearchValues.Create("aąeęėiįyouųū");

    public static Verb? Conjugate(PrincipalParts parts) => parts switch
    {
        { Infinitive: [.. var plain, 's'], Present: [.. var present, 's', 'i'], Past: [.. var past, 's', 'i'] } =>
            Conjugate(new PrincipalParts(plain, present, past)) is { } verb ? ReflexiveVerb.From(verb) : null,
        { Infinitive: [.. var stem, 't', 'i'] } when Present(parts.Present) is { } present && Past(parts.Past) is { } past =>
            new Verb(
                parts.Infinitive,
                present,
                past,
                Future(stem),
                new PersonForms(stem + "davau", stem + "davai", stem + "davo", stem + "davome", stem + "davote"),
                Imperative(stem),
                new PersonForms(stem + "čiau", stem + "tum", stem + "tų", stem + "tumėme", stem + "tumėte")),
        _ => null,
    };

    /// <summary>The last vowel of the third person gives the three conjugations: dirba, myli, skaito.</summary>
    private static PersonForms? Present(string third) => third switch
    {
        "yra" => new PersonForms("esu", "esi", "yra", "esame", "esate"),
        [.. var stem, 'i', 'a'] => PersonForms.PluralFromThird(stem + "iu", Spelling.Harden(stem) + "i", third),
        [.. var stem, 'a'] => PersonForms.PluralFromThird(stem + "u", stem + "i", third),
        [.. var stem, 'i'] => PersonForms.PluralFromThird(Spelling.Soften(stem) + "u", third, third),
        [.. var stem, 'o'] => PersonForms.PluralFromThird(stem + "au", stem + "ai", third),
        _ => null,
    };

    private static PersonForms? Past(string third) => third switch
    {
        [.. var stem, 'o'] => PersonForms.PluralFromThird(stem + "au", stem + "ai", third),
        [.. var stem, 'ė'] => PersonForms.PluralFromThird(Spelling.Soften(stem) + "au", stem + "ei", third),
        _ => null,
    };

    private static PersonForms Future(string infinitiveStem)
    {
        string stem = AddFutureS(infinitiveStem);
        return new PersonForms(stem + "iu", stem + "i", AddFutureS(ShortenOnlyVowel(infinitiveStem)), stem + "ime", stem + "ite");
    }

    /// <summary>The s of the future merges with a final s, š, z or ž: nešti, nešiu; vežti, vešiu.</summary>
    private static string AddFutureS(string stem) => stem switch
    {
        [.., 's' or 'š'] => stem,
        [.. var start, 'z'] => start + "s",
        [.. var start, 'ž'] => start + "š",
        _ => stem + "s",
    };

    /// <summary>A stem whose only vowel is a final -y or -ū is short in the third person future: būti, bus; lyti, lis.</summary>
    private static string ShortenOnlyVowel(string stem) => stem switch
    {
        _ when stem.AsSpan().IndexOfAny(Vowels) != stem.Length - 1 => stem,
        [.. var start, 'y'] => start + "i",
        [.. var start, 'ū'] => start + "u",
        _ => stem,
    };

    /// <summary>The k of the imperative replaces a final k or g: bėgti, bėk.</summary>
    private static PersonForms Imperative(string infinitiveStem)
    {
        string command = (infinitiveStem is [.. var start, 'k' or 'g'] ? start : infinitiveStem) + "k";
        return new PersonForms(null, command, null, command + "ime", command + "ite");
    }
}
