using System.ComponentModel;
using System.Text.Json.Serialization;

namespace Gandrius.Api.Accounts;

internal sealed record SentSecondStep(
    [property: Description("Six digits from the authenticator app, or a recovery code. Spaces and dashes don’t matter.")] string Code);

internal sealed record SecondStepResponse(SecondStepResult Result);

[JsonConverter(typeof(JsonStringEnumConverter<SecondStepResult>))]
[Description("With “locked”, there were too many wrong codes, and for an hour only a passkey helps. With “ended”, they have to start again.")]
internal enum SecondStepResult
{
    [JsonStringEnumMemberName("signed-in")]
    SignedIn,

    [JsonStringEnumMemberName("wrong")]
    Wrong,

    [JsonStringEnumMemberName("locked")]
    Locked,

    [JsonStringEnumMemberName("ended")]
    Ended,
}

internal sealed record AuthenticatorResponse(
    [property: Description("For an app that can’t scan the picture, in base32.")] string Secret,
    [property: Description("What the QR code says.")] string Uri);

internal sealed record SentAppCode(
    [property: Description("Six digits from the authenticator app.")] string Code,
    [property: Description("The secret that this page shows. Another tab can have made a new one since.")] string Secret);

internal sealed record TwoStepResponse(
    TwoStepResult Result,
    [property: Description("Once it’s on. Each works once instead of the app, and nobody can see them again.")]
    IReadOnlyList<string>? RecoveryCodes = null);

[JsonConverter(typeof(JsonStringEnumConverter<TwoStepResult>))]
[Description("With “replaced”, another tab or device made a new secret, and they have to start again.")]
internal enum TwoStepResult
{
    [JsonStringEnumMemberName("on")]
    On,

    [JsonStringEnumMemberName("wrong")]
    Wrong,

    [JsonStringEnumMemberName("replaced")]
    Replaced,
}
