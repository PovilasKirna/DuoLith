using System.Globalization;
using System.Security.Claims;
using Gandrius.Application.Progress;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;

namespace Gandrius.Api.Progress;

/// <summary>
/// Remembers which learner a browser belongs to. Only this API can read or make the cookie. It holds the learner's id,
/// not the guest key, so signing in later can end the key and keep the learner. The stamp in it lets the API end cookies.
/// </summary>
internal static class LearnerCookie
{
    private const string Scheme = "learner";
    private const string Stamp = "stamp";
    private const string SignedInAt = "signed-in-at";
    private const string Strong = "strong";

    // The longest that Chrome keeps a cookie. It starts again when more than half of it is over.
    private static readonly TimeSpan Lifetime = TimeSpan.FromDays(400);

    public static IServiceCollection AddLearnerCookie(this IServiceCollection services)
    {
        // Only endpoints that ask who the learner is may read the cookie. By default, every request does, and then renews an
        // old cookie. The course is the same for everyone, and shared caches don't keep an answer with a cookie in it.
        AppContext.SetSwitch("Microsoft.AspNetCore.Authentication.SuppressAutoDefaultScheme", true);
        services.AddAuthentication().AddCookie(Scheme, options =>
        {
            // With this prefix and path, a browser refuses the cookie from every other site under the same domain.
            options.Cookie.Name = $"__Host-{Scheme}";
            options.Cookie.Path = "/";
            options.Cookie.SameSite = SameSiteMode.Lax;
            options.Cookie.SecurePolicy = CookieSecurePolicy.Always;
            options.ExpireTimeSpan = Lifetime;
            options.SlidingExpiration = true;
            options.Events.OnValidatePrincipal = RefuseEndedAsync;
        });
        return services;
    }

    /// <summary>Returns null without a cookie, and with one that is too old, was ended, or isn't from this API.</summary>
    public static async Task<RememberedLearner?> ReadLearnerAsync(this HttpContext context)
    {
        var result = await context.AuthenticateAsync(Scheme);
        return result.Principal is { } person ? Read(person) : null;
    }

    /// <summary>Null for a guest. A cookie from before December 2026 doesn't say how, so that one isn't strong.</summary>
    public static async Task<SignIn?> ReadSignInAsync(this HttpContext context)
    {
        var result = await context.AuthenticateAsync(Scheme);
        return result.Principal is { } person
            && long.TryParse(person.FindFirstValue(SignedInAt), CultureInfo.InvariantCulture, out var seconds)
                ? new SignIn(DateTimeOffset.FromUnixTimeSeconds(seconds), person.HasClaim(claim => claim.Type == Strong))
                : null;
    }

    public static Task ForgetLearnerAsync(this HttpContext context) => context.SignOutAsync(Scheme);

    /// <param name="signIn">Null for a guest.</param>
    public static Task RememberLearnerAsync(this HttpContext context, RememberedLearner learner, SignIn? signIn = null)
    {
        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, learner.Id.ToString()),
            new(Stamp, learner.Stamp.ToString()),
        };
        if (signIn is not null)
        {
            claims.Add(new(SignedInAt, signIn.At.ToUnixTimeSeconds().ToString(CultureInfo.InvariantCulture)));
            if (signIn.IsStrong)
            {
                claims.Add(new(Strong, "yes"));
            }
        }

        return context.SignInAsync(
            Scheme,
            new ClaimsPrincipal(new ClaimsIdentity(claims, Scheme)),
            new AuthenticationProperties { IsPersistent = true });
    }

    private static async Task RefuseEndedAsync(CookieValidatePrincipalContext context)
    {
        var learners = context.HttpContext.RequestServices.GetRequiredService<ILearnerStore>();
        if (context.Principal is not { } person
            || Read(person) is not { } learner
            || !await learners.IsStillValidAsync(learner, context.HttpContext.RequestAborted))
        {
            context.RejectPrincipal();
        }
    }

    private static RememberedLearner? Read(ClaimsPrincipal person) =>
        Guid.TryParse(person.FindFirstValue(ClaimTypes.NameIdentifier), out var id)
        && Guid.TryParse(person.FindFirstValue(Stamp), out var stamp)
            ? new RememberedLearner(id, stamp)
            : null;
}
