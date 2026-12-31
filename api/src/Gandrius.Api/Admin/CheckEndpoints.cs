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
        admin.MapGet("/lines", GetLinesAsync)
            .Needs(Right.CheckLines)
            .WithName("GetLines")
            .WithSummary("Every line of the live course in the order of the path, with the recording it plays now.");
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

    private static async Task<Ok<AdminLines>> GetLinesAsync(
        IReleaseStore releases,
        IRecordingStore recordings,
        IRecordingChoices choices,
        CancellationToken cancellationToken)
    {
        if (await releases.FindLiveAsync(cancellationToken) is not { } live)
        {
            return TypedResults.Ok(new AdminLines([], []));
        }

        var release = await releases.FindAsync(live.Number, cancellationToken)
            ?? throw new InvalidOperationException($"Release {live.Number} is live but missing");
        var spoken = (await recordings.ListSpokenAsync(cancellationToken)).ToDictionary(recording => recording.Text);
        var newOnes = await choices.CountNewAsync(cancellationToken);
        var topics = release.Course.Levels
            .SelectMany(level => level.Topics, (level, topic) => new AdminTopic(topic.Id, topic.Name, topic.Translation, level.Number))
            .ToList();
        return TypedResults.Ok(new AdminLines(
            topics,
            [
                .. topics
                    .SelectMany(
                        topic => release.Course.LinesOf(release.Course.FindTopic(topic.Id)!),
                        (topic, line) => ToLine(topic, line, spoken, newOnes))
                    .DistinctBy(line => line.Id),
            ]));
    }

    private static AdminLine ToLine(
        AdminTopic topic,
        ReleasedLine line,
        Dictionary<string, Recording> spoken,
        IReadOnlyDictionary<string, int> newOnes)
    {
        var text = line.Content.Lithuanian.First();
        var key = SpokenText.KeyOf(text);
        return new AdminLine(
            line.Id,
            topic.Id,
            line.Content switch
            {
                Word => AdminLineKind.Word,
                Phrase => AdminLineKind.Phrase,
                WrittenDrill => AdminLineKind.Drill,
                _ => throw new UnreachableException($"Release line {line.Id} isn't finished"),
            },
            text,
            line.Content.Translation,
            CheckedText.HashOf(text, line.Content.Translation),
            spoken.GetValueOrDefault(key),
            newOnes.GetValueOrDefault(key));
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
        ChecksRequest request, HttpContext context, ICheckStore checks, TimeProvider clock, CancellationToken cancellationToken)
    {
        var me = context.ReadMember().LearnerId;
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
        return TypedResults.NoContent();

        static ProblemHttpResult Refuse(string detail) =>
            TypedResults.Problem(detail, statusCode: StatusCodes.Status400BadRequest);
    }

    [GeneratedRegex(@"^[0-9a-f]{64}\z")]
    private static partial Regex Hash();
}

/// <param name="Topics">In the order of the path.</param>
internal sealed record AdminLines(IReadOnlyList<AdminTopic> Topics, IReadOnlyList<AdminLine> Lines);

internal sealed record AdminTopic(string Id, string Name, string Translation, int Level);

internal sealed record AdminLine(
    string Id,
    string TopicId,
    AdminLineKind Kind,
    [property: Description("With the right ending when it's a drill.")] string Lt,
    string En,
    [property: Description("Changes with either side of the line. A check of the text names it.")] string TextHash,
    [property: Description("What learners hear now. Null when the line is silent.")] Recording? Recording,
    [property: Description("How many recordings are newer than that one, for someone to choose from.")] int NewRecordings);

internal enum AdminLineKind
{
    Word,
    Phrase,
    Drill,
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
    string? Note = null);
