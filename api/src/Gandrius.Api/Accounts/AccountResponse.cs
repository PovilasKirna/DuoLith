using System.ComponentModel;
using System.Text.Json.Serialization;
using Gandrius.Api.Progress;
using Gandrius.Application.Accounts;

namespace Gandrius.Api.Accounts;

internal sealed record AccountResponse(
    [property: Description("Who the cookie belongs to, also when it’s a guest. Null without a cookie that counts.")]
    Guid? Learner,
    [property: Description("How this learner can sign in. Empty for a guest.")]
    IReadOnlyList<WayToSignInResponse> WaysToSignIn,
    [property: Description("Whether they signed in here in the last 10 minutes. Changing or deleting the account needs that.")]
    bool HasJustSignedIn,
    [property: Description("Whether to offer them a passkey now. That’s once for each account, and not when it has one.")]
    bool IsOfferDue,
    [property: Description("Whether Google or an emailed code isn’t enough for this account.")] bool HasTwoSteps,
    [property: Description("Whether someone has just done the first step here, and the second is missing. The cookie still belongs to whoever was here before.")]
    bool NeedsSecondStep,
    [property: Description("Whether they may use the admin panel. Changing the account then needs a sign-in with a passkey or a second step.")]
    bool HasRole,
    [property: Description("The ways that are set up here, for anyone.")] IReadOnlyList<string> Offered);

internal sealed record WayToSignInResponse(
    [property: Description("“google”, or “email” for a code.")] string Way,
    [property: Description("The one that gets the codes, or what Google says it is. Null when Google hasn’t verified it.")] string? Address);

internal sealed record SentGuest(
    string GuestKey,
    [property: Description("Who is signed in, as the browser knows it. A 409 when it’s someone else by now.")] Guid Learner,
    [property: Description("Whether to add the guest’s progress to the account. Null when the learner hasn’t been asked.")]
    bool? Add = null,
    [property: Description("Whether the browser has lessons or answers of the guest that it couldn’t send yet. Then the learner is always asked.")]
    bool HasUnsent = false,
    [property: Description("With a yes: totals from before there were events, when the browser couldn’t send them as the guest.")]
    SentImport? Import = null);

internal sealed record JoinResponse(JoinOutcome Outcome)
{
    public static JoinResponse From(GuestOutcome outcome) => new(outcome switch
    {
        GuestOutcome.Ask => JoinOutcome.Ask,
        GuestOutcome.Joined => JoinOutcome.Joined,
        GuestOutcome.NoAccount => JoinOutcome.NoAccount,
        _ => JoinOutcome.LeftOut,
    });
}

[JsonConverter(typeof(JsonStringEnumConverter<JoinOutcome>))]
[Description("With “ask”, the learner has to say whether to add the progress. With “no-account”, nobody has signed in, and nothing has changed. Otherwise the guest key has ended.")]
internal enum JoinOutcome
{
    [JsonStringEnumMemberName("ask")]
    Ask,

    [JsonStringEnumMemberName("joined")]
    Joined,

    [JsonStringEnumMemberName("left-out")]
    LeftOut,

    [JsonStringEnumMemberName("no-account")]
    NoAccount,
}
