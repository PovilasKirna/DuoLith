using System.Security.Claims;
using Gandrius.Api.Progress;
using Gandrius.Application.Accounts;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Google;
using Microsoft.AspNetCore.WebUtilities;

namespace Gandrius.Api.Accounts;

/// <summary>
/// Asks Google who someone is, and gives the browser the cookie of their learner. ASP.NET Core does the part with Google:
/// a callback only counts in the browser that started it, and once.
/// </summary>
internal static partial class GoogleSignIn
{
    public const string Scheme = "google";

    private const string EmailVerified = "email_verified";

    /// <summary>
    /// Without a client id and secret, as on a developer's computer, the API works without Google. Online, it also needs the
    /// certificate for the cookie keys, so that there's never an account whose cookies a copy of the database can make.
    /// </summary>
    public static IServiceCollection AddGoogleSignIn(
        this IServiceCollection services, IConfiguration configuration, IHostEnvironment environment)
    {
        var (id, secret) = (configuration["Authentication:Google:ClientId"], configuration["Authentication:Google:ClientSecret"]);
        var isProtected = environment.IsDevelopment() || !string.IsNullOrEmpty(configuration[CookieKeySettings.Certificate]);
        if (string.IsNullOrEmpty(id) || string.IsNullOrEmpty(secret) || !isProtected)
        {
            return services;
        }

        services.AddAuthentication().AddGoogle(Scheme, options =>
        {
            (options.ClientId, options.ClientSecret) = (id, secret);
            options.CallbackPath = "/api/account/google/callback";

            // Shows that the browser that comes back is the one that left. With this prefix and path, no other site under the
            // same domain can put one there, which would sign the learner in as someone else. Google sends the browser back
            // with a normal link, so it doesn't have to work inside other sites.
            options.CorrelationCookie.Name = "__Host-google-";
            options.CorrelationCookie.Path = "/";
            options.CorrelationCookie.SameSite = SameSiteMode.Lax;
            options.CorrelationCookie.SecurePolicy = CookieSecurePolicy.Always;

            // Who it is and their address, but not their name and picture.
            options.Scope.Remove("profile");
            options.ClaimActions.Clear();
            options.ClaimActions.MapJsonKey(ClaimTypes.NameIdentifier, "sub");
            options.ClaimActions.MapJsonKey(ClaimTypes.Email, "email");
            options.ClaimActions.MapJsonKey(EmailVerified, EmailVerified);

            options.Events.OnTicketReceived = FinishAsync;
            options.Events.OnAccessDenied = context => GoBack(context, context.Properties, problem: "cancelled");
            options.Events.OnRemoteFailure = context => GoBack(
                context,

                // When Google can't be reached, ASP.NET Core doesn't pass on what the state says.
                context.Properties ?? options.StateDataFormat.Unprotect(context.Request.Query["state"]),
                problem: "failed");
        });
        return services;
    }

    private static async Task FinishAsync(TicketReceivedContext context)
    {
        var http = context.HttpContext;
        var services = http.RequestServices;
        try
        {
            var now = services.GetRequiredService<TimeProvider>().GetUtcNow();
            var learner = await services.GetRequiredService<IAccountStore>().SignInAsync(
                WhoIs(context.Principal!), (await http.ReadLearnerAsync())?.Id, now, http.RequestAborted);
            await http.RememberLearnerAsync(learner, signedInAt: now);
            context.Response.Redirect(context.ReturnUri ?? "/");
            context.HandleResponse();
        }
        catch (Exception error) when (!http.RequestAborted.IsCancellationRequested)
        {
            // The learner is looking at the address of the callback, so an error in JSON would be the whole page.
            LogNotSaved(services.GetRequiredService<ILoggerFactory>().CreateLogger(typeof(GoogleSignIn)), error);
            await GoBack(context, new AuthenticationProperties { RedirectUri = context.ReturnUri }, problem: "failed");
        }
    }

    private static ProvenIdentity WhoIs(ClaimsPrincipal person)
    {
        var id = person.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? throw new InvalidOperationException("Google didn't say who it is");
        var isVerified = bool.TryParse(person.FindFirstValue(EmailVerified), out var verified) && verified;
        return new ProvenIdentity(Scheme, id, isVerified ? person.FindFirstValue(ClaimTypes.Email) : null);
    }

    /// <summary>Back to the page they were on, which reads from its address what went wrong.</summary>
    private static Task GoBack(
        HandleRequestContext<RemoteAuthenticationOptions> context, AuthenticationProperties? properties, string problem)
    {
        context.Response.Redirect(QueryHelpers.AddQueryString(properties?.RedirectUri ?? "/", "sign-in", problem));
        context.HandleResponse();
        return Task.CompletedTask;
    }

    [LoggerMessage(LogLevel.Error, "Google said who it is, but signing in failed")]
    private static partial void LogNotSaved(ILogger logger, Exception error);
}
