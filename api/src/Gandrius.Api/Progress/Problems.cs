using Microsoft.AspNetCore.Http.HttpResults;

namespace Gandrius.Api.Progress;

/// <summary>The ways in which a request about progress is refused. The texts are for developers.</summary>
internal static class Problems
{
    public static ProblemHttpResult BadRequest(string detail) => Problem(StatusCodes.Status400BadRequest, detail);

    public static ProblemHttpResult UnknownGuest() =>
        Problem(StatusCodes.Status401Unauthorized, "Send the guest key.");

    public static ProblemHttpResult AlreadyHasProgress() => Problem(
        StatusCodes.Status409Conflict, "This guest already has progress, so there is nothing to import into.");

    public static ProblemHttpResult TooManyGuests() => Problem(
        StatusCodes.Status429TooManyRequests, "Too many new guests from this address. Try again later.");

    private static ProblemHttpResult Problem(int status, string detail) =>
        TypedResults.Problem(detail, statusCode: status);
}
