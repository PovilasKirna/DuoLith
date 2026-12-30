using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;

namespace Gandrius.Api.Progress;

/// <summary>
/// Remembers which learner a browser belongs to. Only this API can read or make the cookie. It holds the learner's id,
/// not the guest key, so signing in later can end the key and keep the learner.
/// </summary>
internal static class GuestCookie
{
    /// <summary>The cookie is sent here only. The course is the same for everyone, and shared caches keep it.</summary>
    public const string Path = "/progress";

    private const string Scheme = "guest";

    // The longest that Chrome keeps a cookie. It starts again when more than half of it is over.
    private static readonly TimeSpan Lifetime = TimeSpan.FromDays(400);

    public static IServiceCollection AddGuestCookie(this IServiceCollection services)
    {
        services.AddAuthentication(Scheme).AddCookie(Scheme, options =>
        {
            options.Cookie.Name = Scheme;
            options.Cookie.Path = $"/api{Path}";
            options.Cookie.SameSite = SameSiteMode.Lax;
            options.Cookie.SecurePolicy = CookieSecurePolicy.Always;
            options.ExpireTimeSpan = Lifetime;
            options.SlidingExpiration = true;
        });
        return services;
    }

    /// <summary>Returns null without a cookie, and with one that is too old or that this API didn't make.</summary>
    public static async Task<Guid?> ReadGuestAsync(this HttpContext context)
    {
        var result = await context.AuthenticateAsync(Scheme);
        return Guid.TryParse(result.Principal?.FindFirstValue(ClaimTypes.NameIdentifier), out var learner) ? learner : null;
    }

    public static Task RememberGuestAsync(this HttpContext context, Guid learner) =>
        context.SignInAsync(
            Scheme,
            new ClaimsPrincipal(new ClaimsIdentity([new Claim(ClaimTypes.NameIdentifier, learner.ToString())], Scheme)),
            new AuthenticationProperties { IsPersistent = true });
}
