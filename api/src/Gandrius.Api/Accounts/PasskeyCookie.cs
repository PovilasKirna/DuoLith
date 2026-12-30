using Microsoft.AspNetCore.DataProtection;

namespace Gandrius.Api.Accounts;

/// <summary>What the answer to a question about a passkey has to fit.</summary>
internal sealed class PasskeyCookie(IDataProtectionProvider protection)
    : BriefCookie(protection, "__Host-passkey", "Gandrius.Passkey")
{
    public const string ToAdd = "add";
    public const string ToSignIn = "sign-in";

    /// <param name="purpose">A question for one of them can't be answered for the other.</param>
    public new void Keep(HttpContext context, string purpose, string state) => base.Keep(context, purpose, state);

    /// <summary>
    /// Each question has one answer, so the cookie goes too. The store sees to those who kept it.
    /// </summary>
    /// <returns>Null when there's none that still counts.</returns>
    public string? Take(HttpContext context, string purpose)
    {
        Forget(context);
        return Read(context, purpose);
    }
}
