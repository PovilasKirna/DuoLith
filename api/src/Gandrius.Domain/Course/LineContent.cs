namespace Gandrius.Domain.Course;

/// <summary>What a line says and how it's practised. Changing a line means giving it new content.</summary>
public abstract record LineContent(string Translation)
{
    /// <summary>All Lithuanian a learner can see or give as an answer. What the line itself says comes first.</summary>
    public abstract IEnumerable<string> Lithuanian { get; }
}

public sealed record Word(string Text, string Translation) : LineContent(Translation)
{
    public override IEnumerable<string> Lithuanian => [Text];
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
