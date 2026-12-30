using System.Security.Cryptography;
using Microsoft.AspNetCore.DataProtection;

namespace Gandrius.Api.Accounts;

/// <summary>
/// Keeps something in the browser between two requests of a sign-in. Only this API can read or make it, so nothing about an
/// unfinished sign-in has to be in the database.
/// </summary>
/// <param name="name">Starts with "__Host-", so that no other site under the same domain can put one there.</param>
/// <param name="use">Protects it from being used for something else.</param>
internal abstract class BriefCookie(IDataProtectionProvider protection, string name, string use)
{
    private static readonly TimeSpan Lifetime = TimeSpan.FromMinutes(10);

    /// <summary>Also when the request came without it: the browser leaves it out on the way back from Google.</summary>
    public void Forget(HttpContext context) => context.Response.Cookies.Delete(name, Options());

    protected void Keep(HttpContext context, string purpose, string text) =>
        context.Response.Cookies.Append(name, ProtectorFor(purpose).Protect(text, Lifetime), Options());

    /// <returns>Null when there's none that still counts.</returns>
    protected string? Read(HttpContext context, string purpose)
    {
        try
        {
            return context.Request.Cookies[name] is { } text ? ProtectorFor(purpose).Unprotect(text) : null;
        }
        catch (CryptographicException)
        {
            return null;
        }
    }

    private static CookieOptions Options() => new()
    {
        Path = "/",
        Secure = true,
        HttpOnly = true,
        SameSite = SameSiteMode.Strict,
        MaxAge = Lifetime,
    };

    private ITimeLimitedDataProtector ProtectorFor(string purpose) =>
        protection.CreateProtector(use, purpose).ToTimeLimitedDataProtector();
}
