namespace Gandrius.Infrastructure.Course;

/// <summary>A release became the live one. The latest row says which is live now.</summary>
internal sealed class ReleaseActivation(int releaseNumber, DateTimeOffset activatedAt, Guid? activatedBy)
{
    public int Id { get; private set; }

    public int ReleaseNumber { get; private set; } = releaseNumber;

    public DateTimeOffset ActivatedAt { get; private set; } = activatedAt;

    /// <summary>Null when a command or a deployment did it.</summary>
    public Guid? ActivatedBy { get; private set; } = activatedBy;
}
