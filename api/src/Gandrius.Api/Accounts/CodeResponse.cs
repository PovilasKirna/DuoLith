using System.ComponentModel;
using System.Text.Json.Serialization;
using Gandrius.Application.Accounts;

namespace Gandrius.Api.Accounts;

internal sealed record SentAddress(string Email);

internal sealed record SentCode(
    string Email,
    string Code,
    [property: Description("Whether to make an account when there is none with this address. Ask after a “no-account”: someone may have used Google before.")]
    bool MayCreate = false);

internal sealed record CodeResponse(
    CodeResult Result,
    [property: Description("After a wrong code: how many more tries there are.")] int? TriesLeft = null)
{
    public static CodeResponse From(CodeSignIn signIn) => signIn.Outcome switch
    {
        CodeOutcome.SignedIn => new(CodeResult.SignedIn),
        CodeOutcome.NoAccount => new(CodeResult.NoAccount),
        CodeOutcome.Wrong => new(CodeResult.Wrong, signIn.TriesLeft),
        _ => new(CodeResult.Ended),
    };
}

[JsonConverter(typeof(JsonStringEnumConverter<CodeResult>))]
[Description("With “no-account”, the code is right and still works. With “ended”, only a new code helps: this one is too old, was used, had too many wrong tries, was replaced, or belongs to another browser.")]
internal enum CodeResult
{
    [JsonStringEnumMemberName("signed-in")]
    SignedIn,

    [JsonStringEnumMemberName("no-account")]
    NoAccount,

    [JsonStringEnumMemberName("wrong")]
    Wrong,

    [JsonStringEnumMemberName("ended")]
    Ended,
}
