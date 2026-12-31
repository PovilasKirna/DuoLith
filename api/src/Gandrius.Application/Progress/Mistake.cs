namespace Gandrius.Application.Progress;

/// <summary>A wrong answer in a lesson or in practice.</summary>
/// <param name="Given">What they typed, or picked. For a picture or a meaning, that's the id of its word.</param>
public sealed record Mistake(string ItemId, string Exercise, string Given, DateTimeOffset At);
