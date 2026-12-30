using System.Diagnostics.CodeAnalysis;
using System.Globalization;
using Gandrius.Api.Hosting;
using Gandrius.Api.Progress;
using Gandrius.Application.Accounts;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Gandrius.Api.Accounts;

/// <summary>Signing in with six digits that someone gets by email. See docs/design/sign-in.md.</summary>
internal static class CodeEndpoints
{
    private const string Cookie = "__Host-code";

    public static void MapCodes(this RouteGroupBuilder account)
    {
        account.MapPost("/code", SendCodeAsync)
            .WithName("SendCode")
            .WithSummary("Emails a code to sign in with. It only works in this browser, for 10 minutes.")
            .WithDescription(
                "The answer is the same whether or not the address has an account. With a 429, Retry-After says how many seconds to wait.")
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status429TooManyRequests)
            .ProducesProblem(StatusCodes.Status502BadGateway);
        account.MapPost("/code/check", CheckCodeAsync)
            .WithName("CheckCode")
            .WithSummary("Signs in with the code from the email.")
            .ProducesProblem(StatusCodes.Status400BadRequest);
        account.MapPost("/code/add", AddEmailAsync)
            .WithName("AddEmail")
            .WithSummary("With the code from the email, the address can sign in to this account too.")
            .WithDescription("A 403 means that the last time someone signed in here is more than 10 minutes ago.")
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status409Conflict);
    }

    /// <summary>Like Google, only where a copy of the database isn't enough to sign in as someone.</summary>
    public static bool IsOffered(IAccountEmails emails, IConfiguration configuration, IHostEnvironment environment) =>
        emails.CanSend && CookieKeySettings.AreKeysProtected(configuration, environment);

    private static async Task<Results<NoContent, ProblemHttpResult>> SendCodeAsync(
        SentAddress sent,
        HttpContext context,
        IEmailCodeStore codes,
        IAccountEmails emails,
        IConfiguration configuration,
        IHostEnvironment environment,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        if (!IsOffered(emails, configuration, environment))
        {
            return Problem(StatusCodes.Status404NotFound, "Signing in with a code isn't set up here.");
        }

        if (!EmailAddress.TryRead(sent.Email, out var address))
        {
            return Problem(StatusCodes.Status400BadRequest, "This isn't an email address.");
        }

        var visitor = Visitor.HomeOf(context.Connection.RemoteIpAddress).ToString();
        var (code, wait) = await codes.CreateAsync(address, visitor, clock.GetUtcNow(), cancellationToken);
        if (code is null)
        {
            context.Response.Headers.RetryAfter =
                ((long)Math.Ceiling(wait.TotalSeconds)).ToString(CultureInfo.InvariantCulture);
            return Problem(StatusCodes.Status429TooManyRequests, "Too many codes. Wait before asking for another one.");
        }

        if (!await emails.SendCodeAsync(address, code.Digits, cancellationToken))
        {
            return Problem(StatusCodes.Status502BadGateway, "The email couldn't be sent.");
        }

        context.Response.Cookies.Append(Cookie, code.Browser.ToText(), CookieOptions());
        return TypedResults.NoContent();
    }

    private static async Task<Results<Ok<CodeResponse>, ProblemHttpResult>> CheckCodeAsync(
        SentCode sent,
        HttpContext context,
        SignInWithCode signIn,
        SecondStepCookie secondStep,
        IConfiguration configuration,
        IHostEnvironment environment,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        if (!EmailAddress.TryRead(sent.Email, out var address))
        {
            return Problem(StatusCodes.Status400BadRequest, "This isn't an email address.");
        }

        if (!TryReadBrowser(context, configuration, environment, out var browser))
        {
            return TypedResults.Ok(new CodeResponse(CodeResult.Ended));
        }

        var guest = (await context.ReadLearnerAsync())?.Id;
        var result = await signIn.ExecuteAsync(
            address, browser, sent.Code.Trim(), guest, sent.MayCreate, cancellationToken);
        if (result.Learner is { } learner)
        {
            await context.RememberLearnerAsync(learner, new SignIn(clock.GetUtcNow(), IsStrong: false));
            secondStep.Forget(context);
        }
        else if (result.Person is { } person)
        {
            secondStep.Keep(context, person);
        }

        if (result.Outcome is CodeOutcome.SignedIn or CodeOutcome.NeedsSecondStep or CodeOutcome.Ended)
        {
            context.Response.Cookies.Delete(Cookie, CookieOptions());
        }

        return TypedResults.Ok(CodeResponse.From(result));
    }

    /// <param name="learner">Whose account was on the screen. Another tab can have signed in someone else.</param>
    private static async Task<Results<Ok<AddResponse>, ProblemHttpResult>> AddEmailAsync(
        SentCodeToAdd sent,
        HttpContext context,
        AddWayToSignIn add,
        IConfiguration configuration,
        IHostEnvironment environment,
        TimeProvider clock,
        Guid learner)
    {
        if (!EmailAddress.TryRead(sent.Email, out var address))
        {
            return Problem(StatusCodes.Status400BadRequest, "This isn't an email address.");
        }

        var (owner, refusal) = await context.ReadOwnerAsync(learner, clock.GetUtcNow());
        if (owner is null)
        {
            return refusal!;
        }

        if (!TryReadBrowser(context, configuration, environment, out var browser))
        {
            return TypedResults.Ok(new AddResponse(AddResult.Ended));
        }

        var response = AddResponse.From(await add.ExecuteAsync(
            owner, address, browser, sent.Code.Trim(), BrowserName.Read(context.Request)));
        if (response?.Result is not AddResult.Wrong)
        {
            context.Response.Cookies.Delete(Cookie, CookieOptions());
        }

        return response is null ? RecentSignIn.NobodySignedIn() : TypedResults.Ok(response);
    }

    /// <summary>The certificate can go missing while someone still has a code.</summary>
    private static bool TryReadBrowser(
        HttpContext context,
        IConfiguration configuration,
        IHostEnvironment environment,
        [NotNullWhen(true)] out BrowserSecret? browser)
    {
        browser = null;
        return CookieKeySettings.AreKeysProtected(configuration, environment)
            && BrowserSecret.TryRead(context.Request.Cookies[Cookie], out browser);
    }

    /// <summary>With this name and path, no other site under the same domain can put one there.</summary>
    private static CookieOptions CookieOptions() => new()
    {
        Path = "/",
        Secure = true,
        HttpOnly = true,
        SameSite = SameSiteMode.Strict,
        MaxAge = TimeSpan.FromMinutes(10),
    };

    private static ProblemHttpResult Problem(int status, string detail) =>
        TypedResults.Problem(detail, statusCode: status);
}
