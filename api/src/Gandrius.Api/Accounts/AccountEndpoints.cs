using Gandrius.Api.Hosting;
using Gandrius.Api.Progress;
using Gandrius.Application.Accounts;
using Gandrius.Application.Progress;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Mvc;

namespace Gandrius.Api.Accounts;

internal static class AccountEndpoints
{
    /// <summary>Long enough to sign in again and confirm. An old cookie alone isn't enough to change an account.</summary>
    private static readonly TimeSpan RecentSignIn = TimeSpan.FromMinutes(10);

    /// <summary>Signing in and out. See docs/design/sign-in.md.</summary>
    public static void MapAccount(this IEndpointRouteBuilder routes)
    {
        var account = routes.MapGroup("/account").WithTags("Account")
            .NeverCache()
            .ReadFromThisSiteOnly()
            .ProducesProblem(StatusCodes.Status403Forbidden);
        account.MapGet("/", GetAccountAsync)
            .WithName("GetAccount")
            .WithSummary("How the learner that the cookie belongs to can sign in, and which ways there are.");
        account.MapDelete("/", DeleteAccountAsync)
            .WithName("DeleteAccount")
            .WithSummary("Marks the account as deleted and signs out every device. Signing in again brings it back.")
            .WithDescription("A 403 means that the last time someone signed in here is more than 10 minutes ago.")
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status409Conflict);
        account.MapPost("/sign-out", SignOutAsync)
            .WithName("SignOut")
            .WithSummary("Removes the cookie. Other devices stay signed in.")
            .ProducesProblem(StatusCodes.Status409Conflict);

        account.MapPost("/guest", JoinGuestAsync)
            .WithName("JoinGuest")
            .WithSummary("Settles what happens to a guest whose browser has signed in to an account that already existed.")
            .WithDescription("Safe to repeat: once it's settled, the answer stays the same.")
            .WithMetadata(new RequestSizeLimitAttribute(ProgressEndpoints.MaxImportBytes))
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status409Conflict);

        account.MapCodes();

        // A page that the browser goes to, not a request of the website's code.
        account.MapGet("/google", GoToGoogleAsync).ExcludeFromDescription();
    }

    private static async Task<Ok<AccountResponse>> GetAccountAsync(
        HttpContext context,
        IAccountStore accounts,
        IAuthenticationSchemeProvider schemes,
        IAccountEmails emails,
        IConfiguration configuration,
        IHostEnvironment environment,
        CancellationToken cancellationToken)
    {
        List<string> offered = [];
        if (await schemes.GetSchemeAsync(GoogleSignIn.Scheme) is not null)
        {
            offered.Add(GoogleSignIn.Scheme);
        }

        if (CodeEndpoints.IsOffered(emails, configuration, environment))
        {
            offered.Add(WayToSignIn.Email);
        }

        var learner = (await context.ReadLearnerAsync())?.Id;
        var ways = learner is { } id ? await accounts.FindWaysToSignInAsync(id, cancellationToken) : [];
        return TypedResults.Ok(new AccountResponse(
            learner,
            [.. ways.Select(way => new WayToSignInResponse(way.Way, way.Address))],
            offered));
    }

    /// <param name="returnTo">The page to come back to, as a path on this site.</param>
    private static async Task<Results<ChallengeHttpResult, ProblemHttpResult>> GoToGoogleAsync(
        IAuthenticationSchemeProvider schemes, string returnTo = "/")
    {
        // Otherwise a link to us could lead to any other site. ASP.NET Core also allows "~/", which browsers don't know.
        if (!RedirectHttpResult.IsLocalUrl(returnTo) || returnTo[0] != '/')
        {
            return Problem(StatusCodes.Status400BadRequest, "The page to come back to must be a path on this site.");
        }

        return await schemes.GetSchemeAsync(GoogleSignIn.Scheme) is null
            ? Problem(StatusCodes.Status404NotFound, "Signing in with Google isn't set up here.")
            : TypedResults.Challenge(new AuthenticationProperties { RedirectUri = returnTo }, [GoogleSignIn.Scheme]);
    }

    private static async Task<Results<Ok<JoinResponse>, ProblemHttpResult>> JoinGuestAsync(
        SentGuest sent, HttpContext context, IGuestJoiner guests, TimeProvider clock, CancellationToken cancellationToken)
    {
        if (!GuestKey.TryRead(sent.GuestKey, out var key))
        {
            return Problem(StatusCodes.Status400BadRequest, "The guest key isn't 32 bytes in base64url.");
        }

        CheckedImport? import = null;
        if (sent.Import is not null && !sent.Import.TryCheck(out import, out var problem))
        {
            return Problem(StatusCodes.Status400BadRequest, problem);
        }

        var learner = await context.ReadLearnerAsync();
        if (learner is not null && learner.Id != sent.Learner)
        {
            // The answer was meant for the account of someone who was signed in before.
            return SomeoneElse();
        }

        return learner is not null
            && await guests.JoinAsync(
                learner, key, sent.Add, sent.HasUnsent, import, clock.GetUtcNow(), cancellationToken) is { } outcome
                ? TypedResults.Ok(JoinResponse.From(outcome))
                : Problem(StatusCodes.Status401Unauthorized, "Nobody is signed in.");
    }

    /// <param name="learner">Whose account was on the screen. Another tab can have signed in someone else.</param>
    private static async Task<Results<NoContent, ProblemHttpResult>> SignOutAsync(HttpContext context, Guid learner)
    {
        if (await context.ReadLearnerAsync() is { } current && current.Id != learner)
        {
            return SomeoneElse();
        }

        await context.ForgetLearnerAsync();
        return TypedResults.NoContent();
    }

    /// <param name="learner">Whose account was on the screen. Another tab can have signed in someone else.</param>
    private static async Task<Results<NoContent, ProblemHttpResult>> DeleteAccountAsync(
        HttpContext context, IAccountStore accounts, TimeProvider clock, Guid learner, CancellationToken cancellationToken)
    {
        if (await context.ReadLearnerAsync() is not { } current
            || await context.ReadSignInTimeAsync() is not { } signedInAt)
        {
            return Problem(StatusCodes.Status401Unauthorized, "Nobody is signed in.");
        }

        if (current.Id != learner)
        {
            return SomeoneElse();
        }

        var now = clock.GetUtcNow();
        if (now - signedInAt > RecentSignIn)
        {
            return Problem(StatusCodes.Status403Forbidden, "Sign in again first.");
        }

        if (!await accounts.DeleteAsync(current, now, cancellationToken))
        {
            return Problem(StatusCodes.Status401Unauthorized, "Nobody is signed in.");
        }

        await context.ForgetLearnerAsync();
        return TypedResults.NoContent();
    }

    private static ProblemHttpResult SomeoneElse() =>
        Problem(StatusCodes.Status409Conflict, "The cookie belongs to another learner. Read the progress again.");

    private static ProblemHttpResult Problem(int status, string detail) =>
        TypedResults.Problem(detail, statusCode: status);
}
