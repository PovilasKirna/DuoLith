using System.Text.Json;
using Gandrius.Api.Hosting;
using Gandrius.Application.Accounts;
using Gandrius.Application.Course;
using Gandrius.Application.Progress;
using Gandrius.Domain.Course;
using Gandrius.Domain.Grammar.Drills;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Mvc;

namespace Gandrius.Api.Progress;

internal static class ProgressEndpoints
{
    // Two hundred events take about 40 kB.
    private const int MaxRequestBytes = 256 * 1024;

    // Every item of a course of a few thousand.
    public const int MaxImportBytes = 1024 * 1024;

    private const string SomeoneElse = "The cookie belongs to another learner. Read the progress again.";

    private const int ShownMistakes = 3;

    /// <summary>A guest's own progress. See docs/design/guest-progress.md.</summary>
    public static void MapProgress(this IEndpointRouteBuilder routes)
    {
        var progress = routes.MapGroup("/progress").WithTags("Progress")
            .NeverCache()
            .ReadFromThisSiteOnly()
            .ProducesProblem(StatusCodes.Status403Forbidden);
        progress.MapGet("/", GetProgressAsync)
            .WithName("GetProgress")
            .WithSummary("The progress of the guest that the cookie belongs to, or nothing for someone new.");
        progress.MapPost("/events", SaveEventsAsync)
            .WithName("SaveEvents")
            .WithSummary("Saves what a guest did, and returns their progress. Sending the same events again changes nothing.")
            .WithMetadata(new RequestSizeLimitAttribute(MaxRequestBytes))
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status409Conflict)
            .ProducesProblem(StatusCodes.Status410Gone)
            .ProducesProblem(StatusCodes.Status429TooManyRequests);
        progress.MapPost("/import", ImportProgressAsync)
            .WithName("ImportProgress")
            .WithSummary("Takes over progress that a browser saved by itself. Works once, for a guest without any.")
            .WithMetadata(new RequestSizeLimitAttribute(MaxImportBytes))
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status409Conflict);
        progress.MapGet("/mistakes/{wordId}", GetMistakesAsync)
            .WithName("GetMistakes")
            .WithSummary("Where this learner missed a word last: the word itself, or a line that says it.")
            .ProducesProblem(StatusCodes.Status401Unauthorized);
        progress.MapGet("/mistakes/forms/{form}", GetFormMistakesAsync)
            .WithName("GetFormMistakes")
            .WithSummary("Which drills of a case or a time this learner missed last.")
            .ProducesProblem(StatusCodes.Status401Unauthorized);
    }

    private static Task<Results<Ok<LastMistakes>, NotFound, ProblemHttpResult>> GetMistakesAsync(
        string wordId,
        int courseVersion,
        HttpContext context,
        ILearnerStore learners,
        IReleaseStore releases,
        CancellationToken cancellationToken) => FindMistakesAsync(
            context,
            courseVersion,
            learners,
            releases,
            course => course.FindLine(wordId) is { Content: Word } word
                ? [wordId, .. (word.Word?.Uses ?? []).Select(use => use.LineId)]
                : null,
            cancellationToken);

    private static Task<Results<Ok<LastMistakes>, NotFound, ProblemHttpResult>> GetFormMistakesAsync(
        string form,
        int courseVersion,
        HttpContext context,
        ILearnerStore learners,
        IReleaseStore releases,
        CancellationToken cancellationToken) => FindMistakesAsync(
            context,
            courseVersion,
            learners,
            releases,
            course => FormNamed(form) is { } known
                ? [.. course.Lines.Where(line => line.Aim?.Form == known).Select(line => line.Id)]
                : null,
            cancellationToken);

    // A route would read an enum by its name in C#, with a capital, and by its number too.
    private static DrillForm? FormNamed(string name) => Enum.GetValues<DrillForm>()
        .Where(form => JsonNamingPolicy.KebabCaseLower.ConvertName(form.ToString()) == name)
        .Select(form => (DrillForm?)form)
        .FirstOrDefault();

    /// <param name="courseVersion">The one on their screen, which can be older than the live one.</param>
    /// <param name="linesOf">The ids of the lines to look in, or null when what they ask about isn't in the course.</param>
    private static async Task<Results<Ok<LastMistakes>, NotFound, ProblemHttpResult>> FindMistakesAsync(
        HttpContext context,
        int courseVersion,
        ILearnerStore learners,
        IReleaseStore releases,
        Func<ReleasedCourse, IReadOnlyCollection<string>?> linesOf,
        CancellationToken cancellationToken)
    {
        if (await context.ReadLearnerAsync() is not { } learner)
        {
            return Problem(StatusCodes.Status401Unauthorized, "Nobody is known by this cookie.");
        }

        if (await releases.FindAsync(courseVersion, cancellationToken) is not { } release
            || linesOf(release.Course) is not { } lines)
        {
            return TypedResults.NotFound();
        }

        var mistakes = await learners.FindMistakesAsync(learner.Id, lines, ShownMistakes, cancellationToken);
        return TypedResults.Ok(new LastMistakes(
            [.. mistakes.Select(one => new SavedMistake(one.ItemId, one.Exercise, one.Given, one.At))]));
    }

    private static async Task<Results<Ok<ProgressSnapshot>, NoContent>> GetProgressAsync(
        HttpContext context, ILearnerStore learners, TimeProvider clock, CancellationToken cancellationToken)
    {
        if (await context.ReadLearnerAsync() is not { } learner)
        {
            return TypedResults.NoContent();
        }

        await learners.NoteVisitAsync(learner.Id, clock.GetUtcNow(), cancellationToken);
        return await learners.FindProgressAsync(learner.Id, cancellationToken) is { } saved
            ? TypedResults.Ok(saved.ToSnapshot(learner.Id))
            : TypedResults.NoContent();
    }

    private static async Task<Results<Ok<ProgressSnapshot>, ProblemHttpResult>> SaveEventsAsync(
        SentEvents sent,
        HttpContext context,
        ILearnerStore learners,
        IAccountStore accounts,
        SaveEvents saveEvents,
        CreateGuest createGuest,
        NewGuestLimit newGuests,
        CancellationToken cancellationToken)
    {
        if (!CheckedEvents.TryCheck(sent.ToEvents(), out var events, out var problem))
        {
            return Problem(StatusCodes.Status400BadRequest, problem);
        }

        RememberedLearner? learner;
        if (sent.GuestKey is null)
        {
            learner = await context.ReadLearnerAsync();
            if (IsSomeoneElse(sent.Learner, learner))
            {
                return Problem(StatusCodes.Status409Conflict, SomeoneElse);
            }
        }
        else if (!GuestKey.TryRead(sent.GuestKey, out var key))
        {
            return Problem(StatusCodes.Status400BadRequest, "The guest key isn't 32 bytes in base64url.");
        }
        else
        {
            // The key would otherwise sign them out, when another tab has just signed them in.
            if (await context.ReadLearnerAsync() is { } current
                && await accounts.FindWaysToSignInAsync(current.Id, cancellationToken) is { Count: > 0 })
            {
                return Problem(StatusCodes.Status409Conflict, SomeoneElse);
            }

            learner = await learners.FindAsync(key, cancellationToken);
            if (learner is null && !newGuests.Allows(context.Connection.RemoteIpAddress))
            {
                return Problem(StatusCodes.Status429TooManyRequests, "Too many new guests from this address. Try again later.");
            }

            learner ??= await createGuest.ExecuteAsync(key, cancellationToken);
            if (learner is null)
            {
                return await learners.IsGoneAsync(key, cancellationToken)
                    ? Problem(StatusCodes.Status410Gone, "This guest is gone, and nothing of them comes back.")
                    : Problem(StatusCodes.Status401Unauthorized, "This guest has an account now. Sign in.");
            }
        }

        if (learner is null || await saveEvents.ExecuteAsync(learner, events, cancellationToken) is not { } saved)
        {
            return Problem(StatusCodes.Status401Unauthorized, "Send the guest key.");
        }

        if (sent.GuestKey is not null)
        {
            // Not before saving: someone can have signed in meanwhile, and this would take the place of their new cookie.
            await context.RememberLearnerAsync(learner);
        }

        return TypedResults.Ok(saved.ToSnapshot(learner.Id));
    }

    private static async Task<Results<Ok<ProgressSnapshot>, ProblemHttpResult>> ImportProgressAsync(
        SentImport sent,
        HttpContext context,
        ILearnerStore learners,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        if (!sent.TryCheck(out var import, out var problem))
        {
            return Problem(StatusCodes.Status400BadRequest, problem);
        }

        var learner = await context.ReadLearnerAsync();
        if (IsSomeoneElse(sent.Learner, learner))
        {
            return Problem(StatusCodes.Status409Conflict, SomeoneElse);
        }

        if (learner is null
            || await learners.ImportAsync(learner, import, clock.GetUtcNow(), cancellationToken) is not { } result)
        {
            return Problem(StatusCodes.Status401Unauthorized, "Send events with the guest key first. The list can be empty.");
        }

        return result.IsRefused
            ? Problem(StatusCodes.Status409Conflict, "This guest already has progress.")
            : TypedResults.Ok(result.Saved.ToSnapshot(learner.Id));
    }

    /// <summary>
    /// All tabs share the cookie. When someone signs in or out in one of them, another can still have events of the learner
    /// before.
    /// </summary>
    private static bool IsSomeoneElse(Guid? sender, RememberedLearner? learner) =>
        sender is not null && learner is not null && sender != learner.Id;

    private static ProblemHttpResult Problem(int status, string detail) =>
        TypedResults.Problem(detail, statusCode: status);
}
