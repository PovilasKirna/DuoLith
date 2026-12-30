using System.Diagnostics.CodeAnalysis;
using System.Globalization;
using System.Net.Mail;
using System.Text;

namespace Gandrius.Application.Accounts;

/// <summary>An address that can get mail, written the same way whoever types it.</summary>
public sealed class EmailAddress
{
    private const int MaxLength = 254;
    private const int MaxLengthBeforeAt = 64;

    private static readonly IdnMapping Idn = new() { UseStd3AsciiRules = true };

    private EmailAddress(string value) => Value = value;

    /// <summary>In small letters. The part after the @ is as mail servers know it, so "ąžuolas.lt" is "xn--uolas-2wa16f.lt".</summary>
    public string Value { get; }

    public static bool TryRead(string? text, [NotNullWhen(true)] out EmailAddress? address)
    {
        address = null;
        var trimmed = text?.Trim() ?? "";

        // This also accepts a name in front, which isn't an address. Letters outside ASCII are only possible after the @,
        // because hardly any mail server takes them before it. Quotes would make two spellings of the same address.
        if (!MailAddress.TryCreate(trimmed, out var parsed) || parsed.Address != trimmed || !Ascii.IsValid(parsed.User)
            || parsed.User.Length > MaxLengthBeforeAt || !parsed.Host.Contains('.')
            || parsed.User.Any(c => c == '"' || char.IsWhiteSpace(c) || char.IsControl(c)))
        {
            return false;
        }

        try
        {
            var value = $"{parsed.User}@{Idn.GetAscii(parsed.Host)}".ToLowerInvariant();
            address = value.Length <= MaxLength ? new EmailAddress(value) : null;
        }
        catch (ArgumentException)
        {
            return false;
        }

        return address is not null;
    }

    public override string ToString() => Value;
}
