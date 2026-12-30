using Gandrius.Application.Progress;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Mvc;

namespace Gandrius.Api.Progress;

internal static class ProgressEndpoints
{
    // Two hundred events take about 40 kB.
    private const int MaxRequestBytes = 256 * 1024;

    // Every item of a course of a few thousand.
    private const int MaxImportBytes = 1024 * 1024;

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
        progress.MapPost("/import", ImportProgressAsync)
            .WithName("ImportProgress")
            .WithSummary("Takes over progress that a browser saved by itself. Works once, for a guest without any.")
            .WithMetadata(new RequestSizeLimitAttribute(MaxImportBytes))
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status409Conflict)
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
        SentEvents sent, HttpContext context, Guests guests, SaveEvents saveEvents, CancellationToken cancellationToken)
    {
        if (!CheckedEvents.TryCheck(sent.ToEvents(), out var events, out var problem))
        {
            return Problems.BadRequest(problem);
        }

        var (guest, refusal) = await guests.IdentifyAsync(context, sent.GuestKey, cancellationToken);
        if (guest is not { } id)
        {
            return refusal!;
        }

        return await saveEvents.ExecuteAsync(id, events, cancellationToken) is { } saved
            ? TypedResults.Ok(saved.ToSnapshot())
            : Problems.UnknownGuest();
    }

    private static async Task<Results<Ok<ProgressSnapshot>, ProblemHttpResult>> ImportProgressAsync(
        SentImport sent,
        HttpContext context,
        Guests guests,
        ILearnerStore learners,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        if (!sent.TryCheck(out var import, out var problem))
        {
            return Problems.BadRequest(problem);
        }

        var (guest, refusal) = await guests.IdentifyAsync(context, sent.GuestKey, cancellationToken);
        if (guest is not { } id)
        {
            return refusal!;
        }

        return await learners.ImportAsync(id, import, clock.GetUtcNow(), cancellationToken) switch
        {
            null => Problems.UnknownGuest(),
            { IsRefused: true } => Problems.AlreadyHasProgress(),
            var result => TypedResults.Ok(result.Saved.ToSnapshot()),
        };
    }

    private static ValueTask<object?> NeverCacheAsync(EndpointFilterInvocationContext context, EndpointFilterDelegate next)
    {
        context.HttpContext.Response.Headers.CacheControl = "private, no-store";
        return next(context);
    }
}
