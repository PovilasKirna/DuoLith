using System.Buffers.Text;
using System.Diagnostics.CodeAnalysis;
using System.Security.Cryptography;

namespace Gandrius.Application.Progress;

/// <summary>
/// The secret with which a browser finds its learner again. Whoever has it can see that learner's progress, so only
/// its hash is ever kept. The key is random and too long to guess, so the hash needs no salt.
/// </summary>
public sealed class GuestKey
{
    private const int Length = 32;

    private GuestKey(byte[] hash) => Hash = hash;

    public byte[] Hash { get; }

    /// <param name="text">32 random bytes in base64url.</param>
    public static bool TryRead(string text, [NotNullWhen(true)] out GuestKey? key)
    {
        key = Base64Url.IsValid(text, out var length) && length == Length
            ? new GuestKey(SHA256.HashData(Base64Url.DecodeFromChars(text)))
            : null;
        return key is not null;
    }
}
