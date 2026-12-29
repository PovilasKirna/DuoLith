namespace Gandrius.Infrastructure.Course;

/// <summary>A release became the live one. The latest row says which is live now.</summary>
internal sealed class ReleaseActivation(int releaseNumber, DateTimeOffset activatedAt)
{
    public int Id { get; private set; }

    public int ReleaseNumber { get; private set; } = releaseNumber;

    public DateTimeOffset ActivatedAt { get; private set; } = activatedAt;
}
