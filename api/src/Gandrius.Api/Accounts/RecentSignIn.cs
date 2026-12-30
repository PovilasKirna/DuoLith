using Gandrius.Api.Progress;
using Gandrius.Application.Progress;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Gandrius.Api.Accounts;

/// <summary>Changing an account needs a sign-in from just before. An old cookie alone isn't enough.</summary>
internal static class RecentSignIn
{
    /// <summary>Long enough to sign in again and confirm.</summary>
    private static readonly TimeSpan Limit = TimeSpan.FromMinutes(10);

    public static async Task<bool> HasJustSignedInAsync(this HttpContext context, DateTimeOffset now) =>
        await context.ReadSignInTimeAsync() is { } signedInAt && now - signedInAt <= Limit;

    /// <param name="learner">Whose account was on the screen. Another tab can have signed in someone else.</param>
    /// <returns>Who may change their account, or why nobody may.</returns>
    public static async Task<(RememberedLearner? Learner, ProblemHttpResult? Refusal)> ReadOwnerAsync(
        this HttpContext context, Guid learner, DateTimeOffset now)
    {
        if (await context.ReadLearnerAsync() is not { } current || await context.ReadSignInTimeAsync() is null)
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

    private static ProblemHttpResult Problem(int status, string detail) =>
        TypedResults.Problem(detail, statusCode: status);
}
