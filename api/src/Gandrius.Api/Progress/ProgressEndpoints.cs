using Gandrius.Application.Progress;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Mvc;

namespace Gandrius.Api.Progress;

internal static class ProgressEndpoints
{
    // Two hundred events take about 40 kB.
    private const int MaxRequestBytes = 256 * 1024;

    /// <summary>A guest's own progress. See docs/design/guest-progress.md.</summary>
    public static void MapProgress(this IEndpointRouteBuilder routes)
    {
        var progress = routes.MapGroup(GuestCookie.Path).WithTags("Progress").AddEndpointFilter(NeverCacheAsync);
        progress.MapGet("/", GetProgressAsync)
            .WithName("GetProgress")
            .WithSummary("The progress of the guest that the cookie belongs to, or nothing for someone new.");
        progress.MapPost("/events", SaveEventsAsync)
            .WithName("SaveEvents")
            .WithSummary("Saves what a guest did, and returns their progress. Sending the same events again changes nothing.")
            .WithMetadata(new RequestSizeLimitAttribute(MaxRequestBytes))
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status429TooManyRequests);
    }

    private static async Task<Results<Ok<ProgressSnapshot>, NoContent>> GetProgressAsync(
        HttpContext context, ILearnerStore learners, TimeProvider clock, CancellationToken cancellationToken)
    {
        if (await context.ReadGuestAsync() is not { } learner)
        {
            return TypedResults.NoContent();
        }

        await learners.NoteVisitAsync(learner, clock.GetUtcNow(), cancellationToken);
        return await learners.FindProgressAsync(learner, cancellationToken) is { } saved
            ? TypedResults.Ok(saved.ToSnapshot())
            : TypedResults.NoContent();
    }

    private static async Task<Results<Ok<ProgressSnapshot>, ProblemHttpResult>> SaveEventsAsync(
        SentEvents sent,
        HttpContext context,
        ILearnerStore learners,
        SaveEvents saveEvents,
        NewGuestLimit newGuests,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        // The JSON reader refuses null everywhere but inside a list.
        if (sent.Events.Any(one => one is null))
        {
            return Problem(StatusCodes.Status400BadRequest, "An event is null.");
        }

        if (!CheckedEvents.TryCheck(sent.ToEvents(), out var events, out var problem))
        {
            return Problem(StatusCodes.Status400BadRequest, problem);
        }

        Guid? learner;
        if (sent.GuestKey is null)
        {
            learner = await context.ReadGuestAsync();
        }
        else if (!GuestKey.TryRead(sent.GuestKey, out var key))
        {
            return Problem(StatusCodes.Status400BadRequest, "The guest key isn't 32 bytes in base64url.");
        }
        else
        {
            learner = await learners.FindAsync(key, cancellationToken);
            if (learner is null && !newGuests.Allows(context.Connection.RemoteIpAddress))
            {
                return Problem(StatusCodes.Status429TooManyRequests, "Too many new guests from this address. Try again later.");
            }

            learner ??= await learners.CreateAsync(key, clock.GetUtcNow(), cancellationToken);
            await context.RememberGuestAsync(learner.Value);
        }

        return learner is { } id && await saveEvents.ExecuteAsync(id, events, cancellationToken) is { } saved
            ? TypedResults.Ok(saved.ToSnapshot())
            : Problem(StatusCodes.Status401Unauthorized, "Send the guest key.");
    }

    private static ProblemHttpResult Problem(int status, string detail) =>
        TypedResults.Problem(detail, statusCode: status);

    private static ValueTask<object?> NeverCacheAsync(EndpointFilterInvocationContext context, EndpointFilterDelegate next)
    {
        context.HttpContext.Response.Headers.CacheControl = "private, no-store";
        return next(context);
    }
}
