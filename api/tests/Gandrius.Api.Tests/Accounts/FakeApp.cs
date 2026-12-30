using System.Buffers.Binary;
using System.Diagnostics.CodeAnalysis;
using System.Globalization;
using System.Numerics;
using System.Security.Cryptography;

namespace Gandrius.Api.Tests.Accounts;

/// <summary>
/// An authenticator app with one account. It shows six digits that change every 30 seconds, as
/// <see href="https://datatracker.ietf.org/doc/html/rfc6238">RFC 6238</see> says.
/// </summary>
internal sealed class FakeApp(string secret)
{
    private readonly byte[] _key = FromBase32(secret);

    public string Secret { get; } = secret;

    /// <summary>The code that switched it on.</summary>
    public string? Shown { get; set; }

    /// <param name="steps">How many times 30 seconds from now. A phone's clock isn't exact, so the ones around now work too.</param>
    [SuppressMessage("Security", "CA5350", Justification = "The apps only know SHA-1.")]
    public string Show(int steps = 0)
    {
        var time = new byte[8];
        BinaryPrimitives.WriteInt64BigEndian(time, (DateTimeOffset.UtcNow.ToUnixTimeSeconds() / 30) + steps);
        var hash = HMACSHA1.HashData(_key, time);
        var number = BinaryPrimitives.ReadInt32BigEndian(hash.AsSpan(hash[^1] & 0xF)) & int.MaxValue;
        return (number % 1_000_000).ToString("D6", CultureInfo.InvariantCulture);
    }

    /// <summary>A code that no clock shows now.</summary>
    public string ShowWrong()
    {
        var near = Enumerable.Range(-5, 11).Select(Show).ToHashSet();
        return Enumerable.Range(0, 12).Select(each => each.ToString("D6", CultureInfo.InvariantCulture)).First(each => !near.Contains(each));
    }

    private static byte[] FromBase32(string text)
    {
        var number = text.Aggregate(
            BigInteger.Zero, (sum, letter) => (sum * 32) + "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".IndexOf(letter, StringComparison.Ordinal));
        var bytes = number.ToByteArray(isUnsigned: true, isBigEndian: true);
        return [.. new byte[(text.Length * 5 / 8) - bytes.Length], .. bytes];
    }
}
