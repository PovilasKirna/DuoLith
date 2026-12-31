using Gandrius.Api.Progress;
using Gandrius.Application.Admin;
using Gandrius.Application.Progress;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Gandrius.Api.Accounts;

/// <summary>Changing an account needs a sign-in from just before. An old cookie alone isn't enough.</summary>
internal static class RecentSignIn
{
    /// <summary>Long enough to sign in again and confirm.</summary>
    private static readonly TimeSpan Limit = TimeSpan.FromMinutes(10);

    /// <summary>
    /// For someone with a role in the admin panel, it takes a passkey or a second step. Otherwise whoever reads their emails
    /// could add a passkey, and get into the panel with that.
    /// </summary>
    public static async Task<bool> HasJustSignedInAsync(this HttpContext context, DateTimeOffset now) =>
        await context.ReadSignInAsync() is { } signIn
        && now - signIn.At <= Limit
        && (signIn.IsStrong || !await HasRoleAsync(context));

    /// <param name="learner">Whose account was on the screen. Another tab can have signed in someone else.</param>
    /// <returns>Who may change their account, or why nobody may.</returns>
    public static async Task<(RememberedLearner? Learner, ProblemHttpResult? Refusal)> ReadOwnerAsync(
        this HttpContext context, Guid learner, DateTimeOffset now)
    {
        if (await context.ReadLearnerAsync() is not { } current || await context.ReadSignInAsync() is null)
        {
            return (null, NobodySignedIn());
        }

        if (current.Id != learner)
        {
            return (null, SomeoneElse());
        }

        return await context.HasJustSignedInAsync(now)
            ? (current, null)
            : (null, Problem(StatusCodes.Status403Forbidden, "Sign in again first."));
    }

    public static ProblemHttpResult NobodySignedIn() =>
        Problem(StatusCodes.Status401Unauthorized, "Nobody is signed in.");

    public static ProblemHttpResult SomeoneElse() =>
        Problem(StatusCodes.Status409Conflict, "The cookie belongs to another learner. Read the progress again.");

    /// <summary>A 409 would mean that someone else is signed in.</summary>
    public static ProblemHttpResult NotForMember(string detail) =>
        Problem(StatusCodes.Status422UnprocessableEntity, detail);

    private static async Task<bool> HasRoleAsync(HttpContext context) =>
        await context.ReadLearnerAsync() is { } learner
        && await context.RequestServices.GetRequiredService<IMemberStore>()
            .FindAsync(learner.Id, context.RequestAborted) is not null;

    private static ProblemHttpResult Problem(int status, string detail) =>
        TypedResults.Problem(detail, statusCode: status);
}
