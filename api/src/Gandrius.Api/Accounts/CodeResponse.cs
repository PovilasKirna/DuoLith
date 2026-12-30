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

internal sealed record SentCodeToAdd(string Email, string Code);

internal sealed record AddResponse(
    AddResult Result,
    [property: Description("After a wrong code: how many more tries there are.")] int? TriesLeft = null)
{
    /// <summary>Null when nobody is signed in any more.</summary>
    public static AddResponse? From(CodeAddition addition) => addition switch
    {
        { Outcome: AddOutcome.Added or AddOutcome.AlreadyThere } => new(AddResult.Added),
        { Outcome: AddOutcome.Taken } => new(AddResult.Taken),
        { Outcome: AddOutcome.HasAnother } => new(AddResult.HasAnother),
        { Outcome: AddOutcome.SignedOut } => null,
        { TriesLeft: > 0 } => new(AddResult.Wrong, addition.TriesLeft),
        _ => new(AddResult.Ended),
    };
}

[JsonConverter(typeof(JsonStringEnumConverter<AddResult>))]
[Description("With “taken”, the address belongs to another account. With “has-another”, this account already has an address that gets codes. With “ended”, only a new code helps.")]
internal enum AddResult
{
    [JsonStringEnumMemberName("added")]
    Added,

    [JsonStringEnumMemberName("taken")]
    Taken,

    [JsonStringEnumMemberName("has-another")]
    HasAnother,

    [JsonStringEnumMemberName("wrong")]
    Wrong,

    [JsonStringEnumMemberName("ended")]
    Ended,
}

internal sealed record CodeResponse(
    CodeResult Result,
    [property: Description("After a wrong code: how many more tries there are.")] int? TriesLeft = null)
{
    public static CodeResponse From(CodeSignIn signIn) => signIn.Outcome switch
    {
        CodeOutcome.SignedIn => new(CodeResult.SignedIn),
        CodeOutcome.NeedsSecondStep => new(CodeResult.SecondStep),
        CodeOutcome.NoAccount => new(CodeResult.NoAccount),
        CodeOutcome.Wrong => new(CodeResult.Wrong, signIn.TriesLeft),
        _ => new(CodeResult.Ended),
    };
}

[JsonConverter(typeof(JsonStringEnumConverter<CodeResult>))]
[Description("With “second-step”, the account also wants a code from an authenticator app. With “no-account”, the code is right and still works. With “ended”, only a new code helps: this one is too old, was used, had too many wrong tries, was replaced, or belongs to another browser.")]
internal enum CodeResult
{
    [JsonStringEnumMemberName("signed-in")]
    SignedIn,

    [JsonStringEnumMemberName("second-step")]
    SecondStep,

    [JsonStringEnumMemberName("no-account")]
    NoAccount,

    [JsonStringEnumMemberName("wrong")]
    Wrong,

    [JsonStringEnumMemberName("ended")]
    Ended,
}
