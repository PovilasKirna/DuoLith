namespace Gandrius.Domain.Grammar.Rules;

/// <summary>What in a sentence calls for a case, so that a drill can be checked for it.</summary>
public abstract record Cue
{
    private Cue()
    {
    }

    /// <summary>Only the meaning asks for the case, so there's nothing to look for.</summary>
    public sealed record Meaning : Cue;

    /// <summary>A preposition, or yra and nėra, right before the noun.</summary>
    public sealed record WordBefore(string Word) : Cue;

    /// <summary>Any form of a verb. With <paramref name="Negated"/>, the form starts with ne-.</summary>
    public sealed record VerbForm(string Infinitive, bool Negated) : Cue;

    /// <summary>A number from two to nine.</summary>
    public sealed record SmallNumber : Cue;

    /// <summary>A number from ten, or a word such as daug (many).</summary>
    public sealed record LargeNumber : Cue;
}
