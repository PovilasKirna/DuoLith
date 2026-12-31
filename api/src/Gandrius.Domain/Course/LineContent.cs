namespace Gandrius.Domain.Course;

/// <summary>What a line says and how it's practised. Changing a line means giving it new content.</summary>
public abstract record LineContent(string Translation)
{
    /// <summary>All Lithuanian a learner can see or give as an answer. What the line itself says comes first.</summary>
    public abstract IEnumerable<string> Lithuanian { get; }

    /// <summary>What an editor wrote in Lithuanian, which has a gap in it when it's a drill.</summary>
    public virtual string ToWrittenText() => Lithuanian.FirstOrDefault() ?? "";
}

/// <param name="Syllables">
/// With the louder one in capitals: "šy-KREP-šis". One text, because that's how someone checks it. Null until somebody
/// who speaks Lithuanian has said it.
/// </param>
public sealed record Word(string Text, string Translation, string? Syllables = null) : LineContent(Translation)
{
    public override IEnumerable<string> Lithuanian => [Text];

    public IEnumerable<string> FindProblems()
    {
        if (Syllables is null)
        {
            yield break;
        }

        if (Course.Syllables.Read(Syllables) is not var (parts, _))
        {
            yield return "needs exactly one louder syllable in capitals, such as ka-VA";
        }
        else if (!string.Equals(string.Concat(parts), Text.Normalize(), StringComparison.OrdinalIgnoreCase))
        {
            yield return $"its syllables make {string.Concat(parts)}";
        }
    }
}

/// <param name="Alternatives">Other answers that are just as right.</param>
/// <param name="Decoys">Wrong words mixed in when the learner builds the sentence.</param>
public sealed record Phrase(
    string Text,
    string Translation,
    IReadOnlyList<string> Alternatives,
    IReadOnlyList<string> Decoys) : LineContent(Translation)
{
    public override IEnumerable<string> Lithuanian => [Text, .. Alternatives];
}

/// <summary>A line of a kind that only a later version knows. A <see cref="ReleasedCourse"/> leaves it out.</summary>
public sealed record LaterLine() : LineContent("")
{
    public override IEnumerable<string> Lithuanian => [];
}
