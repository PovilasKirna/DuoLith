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

        Content = content;
        Hash = Convert.ToHexStringLower(SHA256.HashData(content.Span));
    }

    public ReadOnlyMemory<byte> Content { get; }

    /// <summary>SHA-256, in small letters.</summary>
    public string Hash { get; }
}
