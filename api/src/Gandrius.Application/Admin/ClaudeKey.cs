using System.Buffers.Text;
using System.Diagnostics.CodeAnalysis;
using System.Security.Cryptography;

namespace Gandrius.Application.Admin;

/// <summary>
/// Lets Claude work on the course in the name of an admin. Whoever has it can do the same, so only its hash is ever kept. It's
/// random and too long to guess, so the hash needs no salt.
/// </summary>
public sealed class ClaudeKey
{
    /// <summary>Says what it is to someone who finds it, and to programs that look for keys in code.</summary>
    public const string Prefix = "gandrius_";

    private const int Length = 32;

    private readonly byte[] _secret;

    private ClaudeKey(byte[] secret) => _secret = secret;

    public byte[] Hash => SHA256.HashData(_secret);

    public static ClaudeKey Create() => new(RandomNumberGenerator.GetBytes(Length));

    public static bool TryRead(string? text, [NotNullWhen(true)] out ClaudeKey? key)
    {
        key = text is not null
            && text.StartsWith(Prefix, StringComparison.Ordinal)
            && Base64Url.IsValid(text.AsSpan(Prefix.Length), out var length)
            && length == Length
                ? new ClaudeKey(Base64Url.DecodeFromChars(text.AsSpan(Prefix.Length)))
                : null;
        return key is not null;
    }

    /// <summary>For whoever makes it, once.</summary>
    public string ToText() => Prefix + Base64Url.EncodeToString(_secret);
}

/// <summary>What an admin calls a key, such as "Claude on my laptop".</summary>
public sealed record KeyName
{
    public const int MaxLength = 40;

    private KeyName(string value) => Value = value;

    public string Value { get; }

    public static bool TryRead(string? text, [NotNullWhen(true)] out KeyName? name)
    {
        var trimmed = text?.Trim();
        name = trimmed is { Length: > 0 and <= MaxLength } && !trimmed.Any(char.IsControl) ? new KeyName(trimmed) : null;
        return name is not null;
    }

    public override string ToString() => Value;
}
