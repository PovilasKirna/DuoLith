using Gandrius.Domain.Course;

namespace Gandrius.Application.Course;

internal static class ReleaseStoreExtensions
{
    /// <summary>What learners have now. Null before the first release.</summary>
    public static async Task<Release?> LoadLiveAsync(this IReleaseStore releases, CancellationToken cancellationToken) =>
        await releases.FindLiveAsync(cancellationToken) is { } live
            ? await releases.FindAsync(live.Number, cancellationToken)
            : null;

    public static Dictionary<string, LineContent> ContentsById(this Release? release) =>
        release?.Course.Lines.ToDictionary(line => line.Id, line => line.Content) ?? [];

    /// <summary>The topics that learners have. Null before the first release.</summary>
    public static IReadOnlySet<string>? TopicIds(this Release? release) =>
        release?.Course.Levels.SelectMany(level => level.Topics).Select(topic => topic.Id).ToHashSet();
}
