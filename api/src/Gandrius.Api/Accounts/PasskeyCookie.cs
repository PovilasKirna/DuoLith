using System.Security.Cryptography;
using Microsoft.AspNetCore.DataProtection;

namespace Gandrius.Api.Accounts;

/// <summary>
/// Between the question and the answer, the browser keeps what the answer has to fit. Only this API can read or make it, so
/// nothing about an unanswered question has to be in the database.
/// </summary>
internal sealed class PasskeyCookie(IDataProtectionProvider protection)
{
    public const string ToAdd = "add";
    public const string ToSignIn = "sign-in";

    private const string Name = "__Host-passkey";

    private static readonly TimeSpan Lifetime = TimeSpan.FromMinutes(10);

    /// <param name="purpose">A question for one of them can't be answered for the other.</param>
    public void Keep(HttpContext context, string purpose, string state) =>
        context.Response.Cookies.Append(Name, ProtectorFor(purpose).Protect(state, Lifetime), Options());

    /// <summary>Each question has one answer, right or wrong, so the cookie goes too.</summary>
    /// <returns>Null when there's none that still counts.</returns>
    public string? Take(HttpContext context, string purpose)
    {
        if (context.Request.Cookies[Name] is not { } text)
        {
            return null;
        }

        context.Response.Cookies.Delete(Name, Options());
        try
        {
            return ProtectorFor(purpose).Unprotect(text);
        }
        catch (CryptographicException)
        {
            return null;
        }
    }

    private ITimeLimitedDataProtector ProtectorFor(string purpose) =>
        protection.CreateProtector("Gandrius.Passkey", purpose).ToTimeLimitedDataProtector();

    /// <summary>With this name and path, no other site under the same domain can put one there.</summary>
    private static CookieOptions Options() => new()
    {
        Path = "/",
        Secure = true,
        HttpOnly = true,
        SameSite = SameSiteMode.Strict,
        MaxAge = Lifetime,
    };
}
