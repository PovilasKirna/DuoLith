using System.Buffers.Text;
using System.Diagnostics.CodeAnalysis;
using System.Security.Cryptography;
using System.Text;

namespace Gandrius.Application.Accounts;

/// <summary>
/// Shows that a code is typed in the browser that asked for it. It's also the key with which the code is hashed. There are
/// only a million codes, so without a secret that the database doesn't have, a copy of it would give them away.
/// </summary>
public sealed class BrowserSecret
{
    private const int Length = 32;

    private readonly byte[] _secret;

    private BrowserSecret(byte[] secret) => _secret = secret;

    /// <summary>To find the code. The secret is random and too long to guess, so the hash needs no salt.</summary>
    public byte[] Hash => SHA256.HashData(_secret);

    public static BrowserSecret Create() => new(RandomNumberGenerator.GetBytes(Length));

    public static bool TryRead(string? text, [NotNullWhen(true)] out BrowserSecret? secret)
    {
        secret = text is not null && Base64Url.IsValid(text, out var length) && length == Length
            ? new BrowserSecret(Base64Url.DecodeFromChars(text))
            : null;
        return secret is not null;
    }

    public byte[] HashCode(string code) => HMACSHA256.HashData(_secret, Encoding.UTF8.GetBytes(code));

    /// <summary>For the browser's cookie, and nothing else.</summary>
    public string ToText() => Base64Url.EncodeToString(_secret);
}
