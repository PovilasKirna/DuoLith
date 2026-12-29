namespace Gandrius.Domain.Grammar;

/// <summary>The seven Lithuanian cases, in the order grammar books list them.</summary>
public enum GrammaticalCase
{
    /// <summary>Vardininkas (kas?): the subject.</summary>
    Nominative,

    /// <summary>Kilmininkas (ko?): the owner, and what isn't there.</summary>
    Genitive,

    /// <summary>Naudininkas (kam?): the person something is for.</summary>
    Dative,

    /// <summary>Galininkas (ką?): the direct object.</summary>
    Accusative,

    /// <summary>Įnagininkas (kuo?): the tool or means.</summary>
    Instrumental,

    /// <summary>Vietininkas (kur?): the place.</summary>
    Locative,

    /// <summary>Šauksmininkas: calling someone.</summary>
    Vocative,
}
