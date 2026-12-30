using Gandrius.Api.Hosting;
using Gandrius.Api.Progress;
using Gandrius.Application.Accounts;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Http.HttpResults;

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
            .WithSummary("How the learner that the cookie belongs to can sign in, or nothing for a guest.");
        account.MapDelete("/", DeleteAccountAsync)
            .WithName("DeleteAccount")
            .WithSummary("Marks the account as deleted and signs out every device. Signing in again brings it back.")
            .WithDescription("A 403 means that the last time someone signed in here is more than 10 minutes ago.")
            .ProducesProblem(StatusCodes.Status401Unauthorized);
        account.MapPost("/sign-out", (Delegate)SignOutAsync)
            .WithName("SignOut")
            .WithSummary("Removes the cookie. Other devices stay signed in.");

        // A page that the browser goes to, not a request of the website's code.
        account.MapGet("/google", GoToGoogleAsync).ExcludeFromDescription();
    }

    private static async Task<Results<Ok<AccountResponse>, NoContent>> GetAccountAsync(
        HttpContext context, IAccountStore accounts, CancellationToken cancellationToken) =>
        await context.ReadLearnerAsync() is { } learner
        && await accounts.FindWaysToSignInAsync(learner.Id, cancellationToken) is { Count: > 0 } ways
            ? TypedResults.Ok(new AccountResponse([.. ways.Select(way => new WayToSignInResponse(way.Way, way.Address))]))
            : TypedResults.NoContent();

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

    private static async Task<NoContent> SignOutAsync(HttpContext context)
    {
        await context.ForgetLearnerAsync();
        return TypedResults.NoContent();
    }

    private static async Task<Results<NoContent, ProblemHttpResult>> DeleteAccountAsync(
        HttpContext context, IAccountStore accounts, TimeProvider clock, CancellationToken cancellationToken)
    {
        if (await context.ReadLearnerAsync() is not { } learner
            || await context.ReadSignInTimeAsync() is not { } signedInAt)
        {
            return Problem(StatusCodes.Status401Unauthorized, "Nobody is signed in.");
        }

        var now = clock.GetUtcNow();
        if (now - signedInAt > RecentSignIn)
        {
            return Problem(StatusCodes.Status403Forbidden, "Sign in again first.");
        }

        if (!await accounts.DeleteAsync(learner, now, cancellationToken))
        {
            return Problem(StatusCodes.Status401Unauthorized, "Nobody is signed in.");
        }

        await context.ForgetLearnerAsync();
        return TypedResults.NoContent();
    }

    private static ProblemHttpResult Problem(int status, string detail) =>
        TypedResults.Problem(detail, statusCode: status);
}
