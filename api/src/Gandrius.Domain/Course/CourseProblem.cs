namespace Gandrius.Domain.Course;

/// <summary>A reason not to release the draft.</summary>
/// <param name="Id">The line or topic to look at.</param>
public sealed record CourseProblem(string Id, string Message)
{
    /// <summary>Set when the dictionary doesn't have it.</summary>
    public string? UnknownWord { get; init; }

    public override string ToString() => $"{Id}: {Message}";
}
