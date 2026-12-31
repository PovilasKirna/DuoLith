using System.Collections.Frozen;

namespace Gandrius.Domain.Grammar.Nouns;

/// <summary>Nouns whose declension can't be seen from the dictionary form, so it has to be learnt.</summary>
internal static class NounClasses
{
    /// <summary>Feminine nouns in -is, with the genitive -ies. Other nouns in -is are masculine, like brolis.</summary>
    public static readonly FrozenSet<string> FeminineIs = Words(
        """
        akis antis ateitis atmintis ausis avis būtis dalis išeitis išmintis iltis kartis krosnis kryptis mintis mirtis
        moteris naktis nosis obelis paslaptis patirtis pažintis pilis pirtis praeitis pusiaunaktis pušis rūšis smiltis sritis
        stotis šaknis šalis širdis ugnis valstis viltis vinis žąsis žuvis
        """);

    /// <summary>The few masculine nouns that decline like the feminine ones above.</summary>
    public static readonly FrozenSet<string> MasculineIsIes = Words("dantis debesis vagis žvėris");

    /// <summary>Nouns that keep a hard stem in the genitive plural: naktų rather than nakčių.</summary>
    public static readonly FrozenSet<string> HardGenitivePlural = Words(
        "dantis debesis durys grindys krūtis moteris naktis obelis pušis šaknis žąsis žuvis žvėris");

    public static readonly FrozenSet<string> PluralOnly = Words(
        """
        klijai ledai marškiniai metai miltai namai nuodai plaukai pusryčiai Trakai
        pietūs
        atostogos Kalėdos kopėčios Kūčios lubos marios salotos Velykos
        kelnės Užgavėnės Vėlinės žirklės
        durys grindys
        """);

    /// <summary>First names are called with -ai: Jonai! Other nouns in -as are called with -e: vyre!</summary>
    public static readonly FrozenSet<string> FirstNames = Words(
        "Antanas Jonas Kazys Lukas Marius Matas Petras Povilas Simonas Tomas");

    private static FrozenSet<string> Words(string words) =>
        words.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries).ToFrozenSet(StringComparer.Ordinal);
}
