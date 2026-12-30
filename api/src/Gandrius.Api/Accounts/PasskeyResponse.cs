using System.Buffers.Text;
using System.ComponentModel;
using System.Text.Json;
using System.Text.Json.Serialization;
using Gandrius.Application.Accounts;

namespace Gandrius.Api.Accounts;

internal sealed record PasskeyResponse(
    [property: Description("In base64url.")] string Id,
    [property: Description("The browser that made it, such as “Chrome on Windows”.")] string Name,
    DateTimeOffset CreatedAt)
{
    public static PasskeyResponse From(Passkey passkey) =>
        new(Base64Url.EncodeToString(passkey.Id), passkey.Name, passkey.CreatedAt);
}

internal sealed record PasskeyOptions(
    [property: Description("For PublicKeyCredential.parseCreationOptionsFromJSON or parseRequestOptionsFromJSON.")]
    JsonElement Options);

internal sealed record SentPasskey(
    [property: Description("The credential that navigator.credentials gave back, from its toJSON.")]
    JsonElement Credential);

internal sealed record AddPasskeyResponse(AddPasskeyResult Result);

[JsonConverter(typeof(JsonStringEnumConverter<AddPasskeyResult>))]
[Description("With “ended”, it took more than 10 minutes, or the question was asked in another browser.")]
internal enum AddPasskeyResult
{
    [JsonStringEnumMemberName("added")]
    Added,

    [JsonStringEnumMemberName("refused")]
    Refused,

    [JsonStringEnumMemberName("too-many")]
    TooMany,

    [JsonStringEnumMemberName("ended")]
    Ended,
}

internal sealed record PasskeySignInResponse(PasskeySignInResult Result);

[JsonConverter(typeof(JsonStringEnumConverter<PasskeySignInResult>))]
[Description("With “refused”, the passkey doesn’t work here, for example because it was removed. With “ended”, it took more than 10 minutes, or the question was asked in another browser.")]
internal enum PasskeySignInResult
{
    [JsonStringEnumMemberName("signed-in")]
    SignedIn,

    [JsonStringEnumMemberName("refused")]
    Refused,

    [JsonStringEnumMemberName("ended")]
    Ended,
}
