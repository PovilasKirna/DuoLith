using Gandrius.Api.Hosting;
using Gandrius.Api.Progress;
using Gandrius.Application.Accounts;
using Gandrius.Application.Admin;
using Gandrius.Application.Progress;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Mvc;

namespace Gandrius.Api.Accounts;

internal static class AccountEndpoints
{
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
            .WithDescription("A 403 means that the last time someone signed in here is more than 10 minutes ago. A 422 means that nobody else is an admin.")
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status409Conflict)
            .ProducesProblem(StatusCodes.Status422UnprocessableEntity);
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

        account.MapPost("/offer", AnswerOfferAsync)
            .WithName("AnswerOffer")
            .WithSummary("Notes that the owner has answered the offer of a passkey, so that nobody asks again.")
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status409Conflict);

        account.MapCodes();
        account.MapPasskeys();
        account.MapTwoSteps();
        account.MapEmailChoices();

        // A page that the browser goes to, not a request of the website's code.
        account.MapGet("/google", GoToGoogleAsync).ExcludeFromDescription();
    }

    private static async Task<Ok<AccountResponse>> GetAccountAsync(
        HttpContext context,
        IAccountStore accounts,
        ITwoStepStore twoSteps,
        IMemberStore members,
        SecondStepCookie secondStep,
        IAuthenticationSchemeProvider schemes,
        IAccountEmails emails,
        IConfiguration configuration,
        IHostEnvironment environment,
        TimeProvider clock,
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

        var arePasskeysOffered = PasskeyEndpoints.AreOffered(configuration, environment);
        if (arePasskeysOffered)
        {
            offered.Add(PasskeyEndpoints.Way);
        }

        var learner = (await context.ReadLearnerAsync())?.Id;
        var ways = learner is { } id ? await accounts.FindWaysToSignInAsync(id, cancellationToken) : [];
        return TypedResults.Ok(new AccountResponse(
            learner,
            [.. ways.Select(way => new WayToSignInResponse(way.Way, way.Address))],
            await context.HasJustSignedInAsync(clock.GetUtcNow()),
            arePasskeysOffered && ways.Count > 0 && await accounts.IsOfferDueAsync(learner!.Value, cancellationToken),
            ways.Count > 0 && await twoSteps.IsOnAsync(learner!.Value, cancellationToken),
            secondStep.Read(context) is not null,
            ways.Count > 0 && await members.FindAsync(learner!.Value, cancellationToken) is not null,
            offered));
    }

    /// <param name="learner">Whose account was on the screen. Another tab can have signed in someone else.</param>
    private static async Task<Results<NoContent, ProblemHttpResult>> AnswerOfferAsync(
        HttpContext context, IAccountStore accounts, TimeProvider clock, Guid learner, CancellationToken cancellationToken)
    {
        if (await context.ReadLearnerAsync() is not { } current || await context.ReadSignInAsync() is null)
        {
            return RecentSignIn.NobodySignedIn();
        }

        if (current.Id != learner)
        {
            return RecentSignIn.SomeoneElse();
        }

        await accounts.AnswerOfferAsync(current.Id, clock.GetUtcNow(), cancellationToken);
        return TypedResults.NoContent();
    }

    /// <param name="returnTo">The page to come back to, as a path on this site.</param>
    /// <param name="addTo">Whose account gets this way to sign in too. Without it, someone signs in.</param>
    private static async Task<Results<ChallengeHttpResult, ProblemHttpResult>> GoToGoogleAsync(
        IAuthenticationSchemeProvider schemes, string returnTo = "/", Guid? addTo = null)
    {
        // Otherwise a link to us could lead to any other site. ASP.NET Core also allows "~/", which browsers don't know.
        if (!RedirectHttpResult.IsLocalUrl(returnTo) || returnTo[0] != '/')
        {
            return Problem(StatusCodes.Status400BadRequest, "The page to come back to must be a path on this site.");
        }

        return await schemes.GetSchemeAsync(GoogleSignIn.Scheme) is null
            ? Problem(StatusCodes.Status404NotFound, "Signing in with Google isn't set up here.")
            : TypedResults.Challenge(GoogleSignIn.Properties(returnTo, addTo), [GoogleSignIn.Scheme]);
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
            return RecentSignIn.SomeoneElse();
        }

        return learner is not null
            && await guests.JoinAsync(
                learner, key, sent.Add, sent.HasUnsent, import, clock.GetUtcNow(), cancellationToken) is { } outcome
                ? TypedResults.Ok(JoinResponse.From(outcome))
                : RecentSignIn.NobodySignedIn();
    }

    /// <param name="learner">Whose account was on the screen. Another tab can have signed in someone else.</param>
    private static async Task<Results<NoContent, ProblemHttpResult>> SignOutAsync(
        HttpContext context, SecondStepCookie secondStep, Guid learner)
    {
        if (await context.ReadLearnerAsync() is { } current && current.Id != learner)
        {
            return RecentSignIn.SomeoneElse();
        }

        secondStep.Forget(context);
        await context.ForgetLearnerAsync();
        return TypedResults.NoContent();
    }

    /// <param name="learner">Whose account was on the screen. Another tab can have signed in someone else.</param>
    private static async Task<Results<NoContent, ProblemHttpResult>> DeleteAccountAsync(
        HttpContext context, DeleteAccount delete, TimeProvider clock, Guid learner)
    {
        var (owner, refusal) = await context.ReadOwnerAsync(learner, clock.GetUtcNow());
        if (owner is null)
        {
            return refusal!;
        }

        switch (await delete.ExecuteAsync(owner, BrowserName.Read(context.Request)))
        {
            case DeleteOutcome.Deleted:
                await context.ForgetLearnerAsync();
                return TypedResults.NoContent();
            case DeleteOutcome.IsLastAdmin:
                return RecentSignIn.NotForMember("Nobody else is an admin.");
            default:
                return RecentSignIn.NobodySignedIn();
        }
    }

    private static ProblemHttpResult Problem(int status, string detail) =>
        TypedResults.Problem(detail, statusCode: status);
}
