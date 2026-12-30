using Gandrius.Api.Progress;
using Gandrius.Application.Accounts;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Gandrius.Api.Accounts;

/// <summary>A second code after Google or an emailed one. See docs/design/sign-in.md.</summary>
internal static class TwoStepEndpoints
{
    private const string Tried = "A 403 means that the last time someone signed in here is more than 10 minutes ago.";

    public static void MapTwoSteps(this RouteGroupBuilder account)
    {
        account.MapPost("/second-step", FinishAsync)
            .WithName("FinishSignIn")
            .WithSummary("Finishes signing in with a code from the authenticator app, or a recovery code.");

        var twoSteps = account.MapGroup("/two-step");
        twoSteps.MapPost("/new", StartAsync)
            .WithName("StartTwoStep")
            .WithSummary("Makes a secret for an authenticator app. Nothing changes until the app has shown a code.")
            .WithDescription($"{Tried} A 409 can also mean that it’s on already.")
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);
        twoSteps.MapPost("/", SwitchOnAsync)
            .WithName("SwitchOnTwoStep")
            .WithSummary("Asks for the second step from now on, and signs out every other browser.")
            .WithDescription($"{Tried} A 409 can also mean that it’s on already.")
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);
        twoSteps.MapDelete("/", SwitchOffAsync)
            .WithName("SwitchOffTwoStep")
            .WithSummary("Stops asking for the second step, and signs out every other browser. Safe to repeat.")
            .WithDescription(Tried)
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);
    }

    private static async Task<Ok<SecondStepResponse>> FinishAsync(
        SentSecondStep sent,
        HttpContext context,
        FinishSignIn finish,
        SecondStepCookie cookie,
        IConfiguration configuration,
        IHostEnvironment environment,
        TimeProvider clock)
    {
        // Without the certificate, a copy of the database would be enough to make the cookie.
        if (cookie.Read(context) is not { } person || !CookieKeySettings.AreKeysProtected(configuration, environment))
        {
            return TypedResults.Ok(new SecondStepResponse(SecondStepResult.Ended));
        }

        var step = await finish.ExecuteAsync(person, sent.Code, BrowserName.Read(context.Request));
        if (step.Learner is { } learner)
        {
            await context.RememberLearnerAsync(learner, signedInAt: clock.GetUtcNow());
        }

        if (step.Outcome is SecondStepOutcome.SignedIn or SecondStepOutcome.Ended)
        {
            cookie.Forget(context);
        }

        return TypedResults.Ok(new SecondStepResponse(step.Outcome switch
        {
            SecondStepOutcome.SignedIn => SecondStepResult.SignedIn,
            SecondStepOutcome.Wrong => SecondStepResult.Wrong,
            SecondStepOutcome.Locked => SecondStepResult.Locked,
            _ => SecondStepResult.Ended,
        }));
    }

    /// <param name="learner">Whose account was on the screen. Another tab can have signed in someone else.</param>
    private static async Task<Results<Ok<AuthenticatorResponse>, ProblemHttpResult>> StartAsync(
        HttpContext context,
        ITwoStepStore twoSteps,
        IConfiguration configuration,
        IHostEnvironment environment,
        TimeProvider clock,
        Guid learner,
        CancellationToken cancellationToken)
    {
        if (!CookieKeySettings.AreKeysProtected(configuration, environment))
        {
            return NotSetUp();
        }

        var (owner, refusal) = await context.ReadOwnerAsync(learner, clock.GetUtcNow());
        if (owner is null)
        {
            return refusal!;
        }

        var made = await twoSteps.StartAsync(owner, cancellationToken);
        return made.Outcome switch
        {
            TwoStepOutcome.Done => TypedResults.Ok(new AuthenticatorResponse(made.Secret!, UriFor(made))),
            TwoStepOutcome.AlreadyOn => AlreadyOn(),
            _ => RecentSignIn.NobodySignedIn(),
        };
    }

    /// <param name="learner">Whose account was on the screen. Another tab can have signed in someone else.</param>
    private static async Task<Results<Ok<TwoStepResponse>, ProblemHttpResult>> SwitchOnAsync(
        SentAppCode sent,
        HttpContext context,
        ITwoStepStore twoSteps,
        IConfiguration configuration,
        IHostEnvironment environment,
        TimeProvider clock,
        Guid learner)
    {
        if (!CookieKeySettings.AreKeysProtected(configuration, environment))
        {
            return NotSetUp();
        }

        var (owner, refusal) = await context.ReadOwnerAsync(learner, clock.GetUtcNow());
        if (owner is null)
        {
            return refusal!;
        }

        var signedInAt = await context.ReadSignInTimeAsync();
        var on = await twoSteps.SwitchOnAsync(owner, sent.Code, sent.Secret, clock.GetUtcNow(), CancellationToken.None);
        switch (on.Outcome)
        {
            case TwoStepOutcome.Done:
                await context.RememberLearnerAsync(on.Learner!, signedInAt);
                return TypedResults.Ok(new TwoStepResponse(TwoStepResult.On, on.RecoveryCodes));
            case TwoStepOutcome.Wrong:
                return TypedResults.Ok(new TwoStepResponse(TwoStepResult.Wrong));
            case TwoStepOutcome.Replaced:
                return TypedResults.Ok(new TwoStepResponse(TwoStepResult.Replaced));
            case TwoStepOutcome.AlreadyOn:
                return AlreadyOn();
            default:
                return RecentSignIn.NobodySignedIn();
        }
    }

    /// <param name="learner">Whose account was on the screen. Another tab can have signed in someone else.</param>
    private static async Task<Results<NoContent, ProblemHttpResult>> SwitchOffAsync(
        HttpContext context,
        SwitchOffTwoSteps switchOff,
        IConfiguration configuration,
        IHostEnvironment environment,
        TimeProvider clock,
        Guid learner)
    {
        if (!CookieKeySettings.AreKeysProtected(configuration, environment))
        {
            return NotSetUp();
        }

        var (owner, refusal) = await context.ReadOwnerAsync(learner, clock.GetUtcNow());
        if (owner is null)
        {
            return refusal!;
        }

        var signedInAt = await context.ReadSignInTimeAsync();
        if (await switchOff.ExecuteAsync(owner, BrowserName.Read(context.Request)) is not { } remembered)
        {
            return RecentSignIn.NobodySignedIn();
        }

        if (remembered != owner)
        {
            await context.RememberLearnerAsync(remembered, signedInAt);
        }

        return TypedResults.NoContent();
    }

    /// <summary>
    /// As <see href="https://github.com/google/google-authenticator/wiki/Key-Uri-Format">the apps expect it</see>.
    /// </summary>
    private static string UriFor(NewAuthenticator made)
    {
        var label = made.Address is { } address ? $"Gandrius:{Uri.EscapeDataString(address)}" : "Gandrius";
        return $"otpauth://totp/{label}?secret={made.Secret}&issuer=Gandrius&digits=6&period=30";
    }

    /// <summary>
    /// The keys for the cookies also protect the secret for the app. Without the certificate, a copy of the database would have
    /// both.
    /// </summary>
    private static ProblemHttpResult NotSetUp() =>
        TypedResults.Problem("Two-step sign-in isn't set up here.", statusCode: StatusCodes.Status404NotFound);

    private static ProblemHttpResult AlreadyOn() =>
        TypedResults.Problem("Two-step sign-in is on already.", statusCode: StatusCodes.Status409Conflict);
}
