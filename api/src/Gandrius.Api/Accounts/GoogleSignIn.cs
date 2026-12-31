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

    /// <summary>The company or school that runs their Google account, if one does.</summary>
    private const string HostedDomain = "hd";

    private const string AddTo = "add-to";
    private const string NotAdded = "not-added";

    /// <summary>
    /// Without a client id and secret, as on a developer's computer, the API works without Google. Online, it also needs the
    /// certificate for the cookie keys.
    /// </summary>
    public static IServiceCollection AddGoogleSignIn(
        this IServiceCollection services, IConfiguration configuration, IHostEnvironment environment)
    {
        var (id, secret) = (configuration["Authentication:Google:ClientId"], configuration["Authentication:Google:ClientSecret"]);
        if (string.IsNullOrEmpty(id) || string.IsNullOrEmpty(secret) || !CookieKeySettings.AreKeysProtected(configuration, environment))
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
            options.ClaimActions.MapJsonKey(HostedDomain, HostedDomain);

            options.Events.OnTicketReceived = FinishAsync;
            options.Events.OnAccessDenied = context => GoBack(context, context.Properties, problem: "cancelled");
            options.Events.OnRemoteFailure = context =>
            {
                // When Google can't be reached, ASP.NET Core doesn't pass on what the state says.
                var properties = context.Properties ?? options.StateDataFormat.Unprotect(context.Request.Query["state"]);
                return GoBack(context, properties, FailureOf(properties));
            };
        });
        return services;
    }

    /// <param name="addTo">Whose account gets this way to sign in too. Google brings it back, and nobody can change it.</param>
    public static AuthenticationProperties Properties(string returnTo, Guid? addTo)
    {
        var properties = new GoogleChallengeProperties { RedirectUri = returnTo };
        if (addTo is { } learner)
        {
            properties.Items[AddTo] = learner.ToString();

            // Otherwise Google takes the one that the browser is signed in with, without asking.
            properties.Prompt = "select_account";
        }

        return properties;
    }

    private static async Task FinishAsync(TicketReceivedContext context)
    {
        var http = context.HttpContext;
        var services = http.RequestServices;
        try
        {
            var now = services.GetRequiredService<TimeProvider>().GetUtcNow();
            if (context.Properties?.Items.TryGetValue(AddTo, out var addTo) is true)
            {
                await AddAsync(context, Guid.Parse(addTo!), now);
                return;
            }

            var (person, secondStep) = (WhoIs(context.Principal!), services.GetRequiredService<SecondStepCookie>());
            if (await services.GetRequiredService<SignInWithGoogle>().ExecuteAsync(
                person, (await http.ReadLearnerAsync())?.Id, BrowserName.Read(http.Request)) is { } learner)
            {
                await http.RememberLearnerAsync(learner, new SignIn(now, IsStrong: false));
                secondStep.Forget(http);
            }
            else
            {
                // The page they come back to reads from the account that there's a second step.
                secondStep.Keep(http, person);
            }

            context.Response.Redirect(context.ReturnUri ?? "/");
            context.HandleResponse();
        }
        catch (Exception error) when (!http.RequestAborted.IsCancellationRequested)
        {
            // The learner is looking at the address of the callback, so an error in JSON would be the whole page.
            LogNotSaved(services.GetRequiredService<ILoggerFactory>().CreateLogger(typeof(GoogleSignIn)), error);
            await GoBack(context, new AuthenticationProperties { RedirectUri = context.ReturnUri }, FailureOf(context.Properties));
        }
    }

    private static async Task AddAsync(TicketReceivedContext context, Guid learner, DateTimeOffset now)
    {
        var http = context.HttpContext;
        var (owner, refusal) = await http.ReadOwnerAsync(learner, now);
        var problem = owner is null
            ? refusal!.StatusCode == StatusCodes.Status403Forbidden ? "too-long-ago" : NotAdded
            : await http.RequestServices.GetRequiredService<AddWayToSignIn>().ExecuteAsync(
                owner, WhoIs(context.Principal!), BrowserName.Read(http.Request)) switch
            {
                AddOutcome.Added or AddOutcome.AlreadyThere => null,
                AddOutcome.Taken => "taken",
                AddOutcome.HasAnother => "has-another",
                _ => NotAdded,
            };
        await GoBack(context, new AuthenticationProperties { RedirectUri = context.ReturnUri }, problem);
    }

    /// <summary>Someone who wanted to add Google is still signed in.</summary>
    private static string FailureOf(AuthenticationProperties? properties) =>
        properties?.Items.ContainsKey(AddTo) is true ? NotAdded : "failed";

    private static ProvenIdentity WhoIs(ClaimsPrincipal person)
    {
        var id = person.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? throw new InvalidOperationException("Google didn't say who it is");
        var isVerified = bool.TryParse(person.FindFirstValue(EmailVerified), out var verified) && verified;
        var email = isVerified ? person.FindFirstValue(ClaimTypes.Email) : null;

        // Google runs the mailbox itself, or a company or school gives it out. Any other address only got an email from
        // Google once. See https://developers.google.com/identity/gsi/web/guides/verify-google-id-token.
        var isSure = email is not null
            && (email.EndsWith("@gmail.com", StringComparison.OrdinalIgnoreCase) || person.HasClaim(claim => claim.Type == HostedDomain));
        return new ProvenIdentity(Scheme, id, email, isSure);
    }

    /// <summary>Back to the page they were on, which reads from its address what went wrong, if anything did.</summary>
    private static Task GoBack(
        HandleRequestContext<RemoteAuthenticationOptions> context, AuthenticationProperties? properties, string? problem)
    {
        var page = properties?.RedirectUri ?? "/";
        context.Response.Redirect(problem is null ? page : QueryHelpers.AddQueryString(page, "sign-in", problem));
        context.HandleResponse();
        return Task.CompletedTask;
    }

    [LoggerMessage(LogLevel.Error, "Google said who it is, but signing in failed")]
    private static partial void LogNotSaved(ILogger logger, Exception error);
}
