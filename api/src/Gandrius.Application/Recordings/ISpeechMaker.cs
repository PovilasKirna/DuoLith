namespace Gandrius.Application.Recordings;

/// <summary>Reads Lithuanian aloud. Each time costs credits, and sounds a little different.</summary>
public interface ISpeechMaker
{
    /// <summary>False without a key, as on a developer's computer.</summary>
    bool CanMake { get; }

    /// <summary>It never tries again by itself, because a try without an answer can still have cost something.</summary>
    /// <exception cref="SpeechNotMadeException">There's no sound.</exception>
    Task<Speech> ReadAsync(string text, Voice voice, CancellationToken cancellationToken);
}

/// <param name="Mp3">All of it, as it was read.</param>
/// <param name="Credits">What it cost.</param>
public sealed record Speech(ReadOnlyMemory<byte> Mp3, int Credits);
