using System.Buffers.Text;
using System.Text.Json;
using Gandrius.Api.Progress;
using Gandrius.Application.Accounts;
using Gandrius.Application.Progress;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Mvc;

namespace Gandrius.Api.Accounts;

/// <summary>Signing in with a face, a finger or a PIN. See docs/design/sign-in.md.</summary>
internal static class PasskeyEndpoints
{
    /// <summary>What it's called in the list of ways that are set up here.</summary>
    public const string Way = "passkey";

    private const int MaxAnswerBytes = 32 * 1024;

    public static void MapPasskeys(this RouteGroupBuilder account)
    {
        var passkeys = account.MapGroup("/passkeys");
        passkeys.MapGet("/", GetPasskeysAsync)
            .WithName("GetPasskeys")
            .WithSummary("The passkeys of whoever is signed in, the newest first.")
            .ProducesProblem(StatusCodes.Status401Unauthorized);
        passkeys.MapPost("/question", AskForPasskeyAsync)
            .WithName("AskForPasskey")
            .WithSummary("Starts signing in with a passkey. The answer has to come from the same browser, within 10 minutes.")
            .ProducesProblem(StatusCodes.Status404NotFound);
        passkeys.MapPost("/sign-in", SignInAsync)
            .WithName("SignInWithPasskey")
            .WithSummary("Signs in with the answer to the question.")
            .WithMetadata(new RequestSizeLimitAttribute(MaxAnswerBytes));
        passkeys.MapPost("/new", AskForNewPasskeyAsync)
            .WithName("AskForNewPasskey")
            .WithSummary("Starts adding a passkey to the account.")
            .WithDescription("A 403 means that the last time someone signed in here is more than 10 minutes ago.")
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);
        passkeys.MapPost("/", AddPasskeyAsync)
            .WithName("AddPasskey")
            .WithSummary("Adds the passkey that the browser made. The owner gets an email.")
            .WithDescription("A 403 means that the last time someone signed in here is more than 10 minutes ago.")
            .WithMetadata(new RequestSizeLimitAttribute(MaxAnswerBytes))
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status409Conflict);
        passkeys.MapDelete("/{id}", RemovePasskeyAsync)
            .WithName("RemovePasskey")
            .WithSummary("Removes a passkey and signs out every other browser. Safe to repeat.")
            .WithDescription("A 403 means that the last time someone signed in here is more than 10 minutes ago. A 422 means that it’s the last key of someone with a role in the admin panel.")
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status409Conflict)
            .ProducesProblem(StatusCodes.Status422UnprocessableEntity);
    }

    /// <summary>Like the other ways, only where a copy of the database isn't enough to sign in as someone.</summary>
    public static bool AreOffered(IConfiguration configuration, IHostEnvironment environment) =>
        CookieKeySettings.AreKeysProtected(configuration, environment);

    private static async Task<Results<Ok<IReadOnlyList<PasskeyResponse>>, ProblemHttpResult>> GetPasskeysAsync(
        HttpContext context, IPasskeyStore passkeys, CancellationToken cancellationToken) =>
        await context.ReadLearnerAsync() is { } learner && await context.ReadSignInAsync() is not null
            ? TypedResults.Ok<IReadOnlyList<PasskeyResponse>>(
                [.. (await passkeys.FindAsync(learner.Id, cancellationToken)).Select(PasskeyResponse.From)])
            : RecentSignIn.NobodySignedIn();

    private static async Task<Results<Ok<PasskeyOptions>, ProblemHttpResult>> AskForPasskeyAsync(
        HttpContext context,
        IPasskeyStore passkeys,
        PasskeyCookie cookie,
        IConfiguration configuration,
        IHostEnvironment environment)
    {
        if (!AreOffered(configuration, environment))
        {
            return NotSetUp();
        }

        var question = await passkeys.AskAsync(SiteOf(context.Request));
        cookie.Keep(context, PasskeyCookie.ToSignIn, question.State);
        return TypedResults.Ok(OptionsOf(question));
    }

    private static async Task<Ok<PasskeySignInResponse>> SignInAsync(
        SentPasskey sent,
        HttpContext context,
        IPasskeyStore passkeys,
        PasskeyCookie cookie,
        SecondStepCookie secondStep,
        IConfiguration configuration,
        IHostEnvironment environment,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        // The certificate can go missing while someone still has a question.
        if (cookie.Take(context, PasskeyCookie.ToSignIn) is not { } state || !AreOffered(configuration, environment))
        {
            return TypedResults.Ok(new PasskeySignInResponse(PasskeySignInResult.Ended));
        }

        var now = clock.GetUtcNow();
        var answer = new PasskeyAnswer(sent.Credential.GetRawText(), state);
        if (await passkeys.SignInAsync(answer, SiteOf(context.Request), now, cancellationToken) is not { } learner)
        {
            return TypedResults.Ok(new PasskeySignInResponse(PasskeySignInResult.Refused));
        }

        // It checks the face, finger or PIN on a device that they have. Those are two steps already.
        await context.RememberLearnerAsync(learner, new SignIn(now, IsStrong: true));
        secondStep.Forget(context);
        return TypedResults.Ok(new PasskeySignInResponse(PasskeySignInResult.SignedIn));
    }

    /// <param name="learner">Whose account was on the screen. Another tab can have signed in someone else.</param>
    private static async Task<Results<Ok<PasskeyOptions>, ProblemHttpResult>> AskForNewPasskeyAsync(
        HttpContext context,
        IPasskeyStore passkeys,
        PasskeyCookie cookie,
        IConfiguration configuration,
        IHostEnvironment environment,
        TimeProvider clock,
        Guid learner,
        CancellationToken cancellationToken)
    {
        if (!AreOffered(configuration, environment))
        {
            return NotSetUp();
        }

        var (owner, refusal) = await context.ReadOwnerAsync(learner, clock.GetUtcNow());
        if (owner is null)
        {
            return refusal!;
        }

        if (await passkeys.AskForNewAsync(owner.Id, SiteOf(context.Request), cancellationToken) is not { } question)
        {
            return RecentSignIn.NobodySignedIn();
        }

        cookie.Keep(context, PasskeyCookie.ToAdd, question.State);
        return TypedResults.Ok(OptionsOf(question));
    }

    /// <param name="learner">Whose account was on the screen. Another tab can have signed in someone else.</param>
    private static async Task<Results<Ok<AddPasskeyResponse>, ProblemHttpResult>> AddPasskeyAsync(
        SentPasskey sent,
        HttpContext context,
        AddPasskey add,
        PasskeyCookie cookie,
        IConfiguration configuration,
        IHostEnvironment environment,
        TimeProvider clock,
        Guid learner)
    {
        var (owner, refusal) = await context.ReadOwnerAsync(learner, clock.GetUtcNow());
        if (owner is null)
        {
            return refusal!;
        }

        // Without the certificate, a copy of the database would be enough to make both cookies. The passkey would stay.
        if (cookie.Take(context, PasskeyCookie.ToAdd) is not { } state || !AreOffered(configuration, environment))
        {
            return TypedResults.Ok(new AddPasskeyResponse(AddPasskeyResult.Ended));
        }

        var answer = new PasskeyAnswer(sent.Credential.GetRawText(), state);
        var outcome = await add.ExecuteAsync(
            owner, answer, SiteOf(context.Request), BrowserName.Read(context.Request));
        return outcome switch
        {
            AddPasskeyOutcome.Added => TypedResults.Ok(new AddPasskeyResponse(AddPasskeyResult.Added)),
            AddPasskeyOutcome.TooMany => TypedResults.Ok(new AddPasskeyResponse(AddPasskeyResult.TooMany)),
            AddPasskeyOutcome.SignedOut => RecentSignIn.NobodySignedIn(),
            _ => TypedResults.Ok(new AddPasskeyResponse(AddPasskeyResult.Refused)),
        };
    }

    /// <param name="id">In base64url.</param>
    /// <param name="learner">Whose account was on the screen. Another tab can have signed in someone else.</param>
    private static async Task<Results<NoContent, ProblemHttpResult>> RemovePasskeyAsync(
        string id, HttpContext context, IPasskeyStore passkeys, TimeProvider clock, Guid learner)
    {
        var (owner, refusal) = await context.ReadOwnerAsync(learner, clock.GetUtcNow());
        if (owner is null)
        {
            return refusal!;
        }

        if (!Base64Url.IsValid(id))
        {
            return TypedResults.NoContent();
        }

        var signIn = await context.ReadSignInAsync();
        var removed = await passkeys.RemoveAsync(owner, Base64Url.DecodeFromChars(id), CancellationToken.None);
        return await AnswerRemovedAsync(context, owner, signIn, removed);
    }

    /// <summary>Also for the two steps. The browser that asked stays signed in.</summary>
    public static async Task<Results<NoContent, ProblemHttpResult>> AnswerRemovedAsync(
        HttpContext context, RememberedLearner owner, SignIn? signIn, RemovedKey removed)
    {
        if (removed.Outcome is RemoveKeyOutcome.IsLastOfMember)
        {
            return RecentSignIn.NotForMember("The last key can't go while the account has a role in the admin panel.");
        }

        if (removed.Learner is not { } remembered)
        {
            return RecentSignIn.NobodySignedIn();
        }

        if (remembered != owner)
        {
            await context.RememberLearnerAsync(remembered, signIn);
        }

        return TypedResults.NoContent();
    }

    /// <summary>A passkey only works on the site that made it, and the browser sees to that too.</summary>
    private static Uri SiteOf(HttpRequest request) => new($"{request.Scheme}://{request.Host}");

    private static PasskeyOptions OptionsOf(PasskeyQuestion question) =>
        new(JsonSerializer.Deserialize<JsonElement>(question.Options));

    private static ProblemHttpResult NotSetUp() =>
        TypedResults.Problem("Passkeys aren't set up here.", statusCode: StatusCodes.Status404NotFound);
}
