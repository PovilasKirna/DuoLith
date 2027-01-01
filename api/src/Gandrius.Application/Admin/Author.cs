namespace Gandrius.Application.Admin;

/// <summary>Who changes the course.</summary>
/// <param name="Learner">The member in whose name it's done.</param>
/// <param name="Key">The key with which Claude did it for them. Null when they did it themselves.</param>
public readonly record struct Author(Guid Learner, Guid? Key = null)
{
    /// <summary>A person, without Claude.</summary>
    public static implicit operator Author(Guid learner) => new(learner);
}
