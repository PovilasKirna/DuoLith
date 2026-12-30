using System.ComponentModel;

namespace Gandrius.Api.Accounts;

internal sealed record AccountResponse(IReadOnlyList<WayToSignInResponse> WaysToSignIn);

internal sealed record WayToSignInResponse(
    [property: Description("Only “google” until there are more.")] string Way,
    [property: Description("What Google says the address is. Null when Google hasn’t verified it.")] string? Address);
