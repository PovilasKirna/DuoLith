namespace Gandrius.Application.Recordings;

/// <summary>Takes a word out of what was read, because a word that's read alone sounds wrong.</summary>
public interface ISentenceCutter
{
    /// <param name="mp3">Such as "Čia yra kava. Kava."</param>
    /// <param name="sentences">How many it has. Between them are the longest pauses.</param>
    /// <returns>Only the last sentence, or null when there aren't enough pauses to tell where it begins.</returns>
    ReadOnlyMemory<byte>? KeepLast(ReadOnlyMemory<byte> mp3, int sentences);
}
