using System.Security.Cryptography;

namespace Gandrius.Application.Recordings;

/// <summary>The sound of one line, as an mp3. Its name comes from what's in it, so another sound is always another file.</summary>
public sealed class RecordingFile
{
    public RecordingFile(ReadOnlyMemory<byte> content)
    {
        if (content.IsEmpty)
        {
            throw new ArgumentException("There's no sound in it", nameof(content));
        }

        // A copy, because whoever made the array can still change it, and then the hash would be wrong.
        Content = content.ToArray();
        Hash = Convert.ToHexStringLower(SHA256.HashData(Content.Span));
    }

    public ReadOnlyMemory<byte> Content { get; }

    /// <summary>SHA-256, in small letters.</summary>
    public string Hash { get; }
}
