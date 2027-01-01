using System.Buffers.Binary;
using System.Buffers.Text;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Gandrius.Api.Tests.Accounts;

/// <summary>
/// A phone or computer that keeps one passkey, and the browser in front of it. It does what
/// <see href="https://www.w3.org/TR/webauthn-3/">WebAuthn</see> says, and can also be told to do it wrong.
/// </summary>
internal sealed class FakeDevice : IDisposable
{
    private const byte SomeoneIsThere = 0x01;
    private const byte KnowsWhoItIs = 0x04;
    private const byte HasNewKey = 0x40;

    private readonly ECDsa _key = ECDsa.Create(ECCurve.NamedCurves.nistP256);
    private readonly byte[] _id = RandomNumberGenerator.GetBytes(16);
    private string? _owner;
    private uint _uses;

    /// <summary>The site that the browser shows.</summary>
    public string Site { get; set; } = "https://localhost";

    /// <summary>Whether it checks the face, finger or PIN.</summary>
    public bool ChecksWhoItIs { get; set; } = true;

    /// <summary>Whether it says how often it was used. Those that are on several devices can't.</summary>
    public bool CountsUses { get; set; } = true;

    /// <summary>Whether it says how it can be reached, such as by USB. LastPass doesn't.</summary>
    public bool SaysHowToReachIt { get; set; } = true;

    public string Id => Base64Url.EncodeToString(_id);

    public void Dispose() => _key.Dispose();

    /// <summary>What <c>navigator.credentials.create()</c> does.</summary>
    public JsonObject Make(JsonElement options)
    {
        _owner = options.GetProperty("user").GetProperty("id").GetString();
        var point = _key.ExportParameters(includePrivateParameters: false).Q;
        byte[] key = [0xA5, 0x01, 0x02, 0x03, 0x26, 0x20, 0x01, 0x21, 0x58, 0x20, .. point.X!, 0x22, 0x58, 0x20, .. point.Y!];
        byte[] data = [.. DataFor(options.GetProperty("rp"), "id", HasNewKey), .. new byte[16], 0, (byte)_id.Length, .. _id, .. key];
        byte[] made =
        [
            0xA3,
            0x63, .. "fmt"u8, 0x64, .. "none"u8,
            0x67, .. "attStmt"u8, 0xA0,
            0x68, .. "authData"u8, 0x58, (byte)data.Length, .. data,
        ];
        var response = new JsonObject
        {
            ["clientDataJSON"] = Base64Url.EncodeToString(BrowserSays("webauthn.create", options)),
            ["attestationObject"] = Base64Url.EncodeToString(made),
        };
        if (SaysHowToReachIt)
        {
            response["transports"] = new JsonArray("internal");
        }

        return Credential(response);
    }

    /// <summary>What <c>navigator.credentials.get()</c> does.</summary>
    public JsonObject Answer(JsonElement options)
    {
        var browserSays = BrowserSays("webauthn.get", options);
        var data = DataFor(options, "rpId", flags: 0);
        var signature = _key.SignData(
            [.. data, .. SHA256.HashData(browserSays)], HashAlgorithmName.SHA256, DSASignatureFormat.Rfc3279DerSequence);
        return Credential(new JsonObject
        {
            ["clientDataJSON"] = Base64Url.EncodeToString(browserSays),
            ["authenticatorData"] = Base64Url.EncodeToString(data),
            ["signature"] = Base64Url.EncodeToString(signature),
            ["userHandle"] = _owner,
        });
    }

    private byte[] DataFor(JsonElement options, string site, byte flags)
    {
        var uses = new byte[4];
        BinaryPrimitives.WriteUInt32BigEndian(uses, CountsUses ? _uses++ : 0);
        flags |= SomeoneIsThere;
        if (ChecksWhoItIs)
        {
            flags |= KnowsWhoItIs;
        }

        return [.. SHA256.HashData(Encoding.UTF8.GetBytes(options.GetProperty(site).GetString()!)), flags, .. uses];
    }

    private byte[] BrowserSays(string type, JsonElement options) => JsonSerializer.SerializeToUtf8Bytes(new
    {
        type,
        challenge = options.GetProperty("challenge").GetString(),
        origin = Site,
        crossOrigin = false,
    });

    private JsonObject Credential(JsonObject response) => new()
    {
        ["id"] = Id,
        ["rawId"] = Id,
        ["type"] = "public-key",
        ["clientExtensionResults"] = new JsonObject(),
        ["response"] = response,
    };
}
