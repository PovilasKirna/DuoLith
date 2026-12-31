using System.ComponentModel;
using System.Diagnostics;
using System.Text.RegularExpressions;
using Gandrius.Api.Accounts;
using Gandrius.Application.Admin;
using Gandrius.Application.Checks;
using Gandrius.Application.Course;
using Gandrius.Application.Recordings;
using Gandrius.Domain.Course;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Gandrius.Api.Admin;

internal static partial class CheckEndpoints
{
    private const int MostAtOnce = 50;

    /// <summary>Saying whether a line is right, and whether it sounds right.</summary>
    public static void MapChecks(this IEndpointRouteBuilder admin)
    {
        admin.MapGet("/checks", GetChecksAsync)
            .Needs(Right.CheckLines)
            .WithName("GetChecks")
            .WithSummary("What each person said last about each text and each sound. The newest comes first, and is the one that counts.");
        admin.MapPost("/checks", SaveChecksAsync)
            .Needs(Right.CheckLines)
            .WithName("SaveChecks")
            .WithSummary($"Saves up to {MostAtOnce} checks. Sending one again changes nothing.")
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status409Conflict);
    }

    private static async Task<Ok<IEnumerable<CheckResponse>>> GetChecksAsync(
        HttpContext context, ICheckStore checks, CancellationToken cancellationToken)
    {
        var me = context.ReadMember().LearnerId;
        return TypedResults.Ok((await checks.ListLatestAsync(cancellationToken)).Select(latest => new CheckResponse(
            latest.Check.Id,
            latest.Check.LineId,
            latest.Check.Subject,
            latest.Check.Hash,
            latest.Check.IsRight,
            latest.Check.Note?.Value,
            latest.Name,
            latest.By == me,
            latest.Check.At)));
    }

    private static async Task<Results<NoContent, ProblemHttpResult>> SaveChecksAsync(
        ChecksRequest request,
        HttpContext context,
        ICheckStore checks,
        IRecordingChoices recordings,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        var member = context.ReadMember();
        var me = member.LearnerId;
        if (request.By != me)
        {
            return RecentSignIn.SomeoneElse();
        }

        if (request.Checks.Count + request.TakenBack.Count > MostAtOnce)
        {
            return Refuse($"At most {MostAtOnce} at once.");
        }

        var now = clock.GetUtcNow();
        List<Check> read = [];
        foreach (var sent in request.Checks)
        {
            if (sent is null || sent.Id == Guid.Empty || !CourseId.IsValid(sent.LineId) || !Hash().IsMatch(sent.Hash))
            {
                return Refuse("A check needs an id, a line and a SHA-256.");
            }

            if (!CheckNote.TryRead(sent.Note, out var note))
            {
                return Refuse($"A note is text with at most {CheckNote.MaxLength} letters.");
            }

            // A clock that's fast would otherwise keep this one above every later one.
            var at = sent.At < now ? sent.At : now;
            read.Add(new Check(sent.Id, sent.LineId, sent.Subject, sent.Hash, sent.IsRight, note, at));
        }

        await checks.SaveAsync(me, read, request.TakenBack, now, cancellationToken);
        if (member.May(Right.MakeRecordings))
        {
            // When this fails, the browser sends all of it again, and what's saved already stays as it is.
            foreach (var sent in request.Checks.Where(sent => sent is { Subject: CheckSubject.Sound, IsRight: true, ChosenFor: not null }))
            {
                await recordings.ChooseAsync(
                    SpokenText.KeyOf(sent.ChosenFor!), sent.Hash, sent.LineId, me, now, cancellationToken);
            }
        }

        return TypedResults.NoContent();

        static ProblemHttpResult Refuse(string detail) =>
            TypedResults.Problem(detail, statusCode: StatusCodes.Status400BadRequest);
    }

    [GeneratedRegex(@"^[0-9a-f]{64}\z")]
    private static partial Regex Hash();
}

internal sealed record CheckResponse(
    Guid Id,
    string LineId,
    CheckSubject Subject,
    string Hash,
    bool IsRight,
    string? Note,
    [property: Description("Who said it. Null when their account was erased.")] string? By,
    bool IsMine,
    DateTimeOffset At);

internal sealed record ChecksRequest(
    [property: Description("Whose they are. Another tab can have signed in someone else since, and a 409 says so.")] Guid By,
    [property: Description("In the order in which they were made.")] IReadOnlyList<CheckRequest> Checks,
    [property: Description("The ids of earlier checks to take back. Someone else's stays.")] IReadOnlyList<Guid> TakenBack);

/// <param name="Id">Made by the browser, so that sending it twice counts once.</param>
internal sealed record CheckRequest(
    Guid Id,
    string LineId,
    CheckSubject Subject,
    string Hash,
    bool IsRight,
    [property: Description("When it was said. One that waited for a connection doesn't count over a later one.")] DateTimeOffset At,
    string? Note = null,
    [property: Description("The text that plays this recording from now on, when it's a new one that sounds right. Only counts from someone who may choose recordings.")]
    string? ChosenFor = null);
