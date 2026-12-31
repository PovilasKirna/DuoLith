using Gandrius.Application.Course;

namespace Gandrius.Infrastructure.Course;

/// <summary>What a release was made from, and what someone said about it.</summary>
internal sealed class StoredReleaseSource(int releaseNumber, ReleaseSource source, string? note)
{
    public int ReleaseNumber { get; private set; } = releaseNumber;

    public ReleaseSource Source { get; private set; } = source;

    public string? Note { get; private set; } = note;
}

/// <summary>
/// A release in which a line was new, gone, or not the same as in the release numbered before it. So the text that a line had in
/// any release is the one from its last change up to that number.
/// </summary>
internal sealed class StoredLineChange(string lineId, int releaseNumber)
{
    public string LineId { get; private set; } = lineId;

    public int ReleaseNumber { get; private set; } = releaseNumber;
}
