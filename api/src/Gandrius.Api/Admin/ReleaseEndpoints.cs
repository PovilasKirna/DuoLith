using System.ComponentModel;
using Gandrius.Application.Admin;
using Gandrius.Application.Course;
using Gandrius.Application.Recordings;
using Gandrius.Domain.Course;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Gandrius.Api.Admin;

internal static class ReleaseEndpoints
{
    private const int MostLettersOfNote = 200;

    /// <summary>What learners get next, and the versions so far.</summary>
    public static void MapReleases(this IEndpointRouteBuilder admin)
    {
        admin.MapGet("/changes", GetChangesAsync)
            .Needs(Right.EditCourse)
            .WithName("GetChanges")
            .WithSummary("What the next release changes, and what stops it.");
        admin.MapGet("/releases", ListReleasesAsync)
            .Needs(Right.EditCourse)
            .WithName("GetReleases")
            .WithSummary("Every version of the course, with the newest first.");

        var releases = admin.MapGroup("/releases").RefuseWhenOff(new ReleaseConflict(IsEditingOff: true));
        releases.MapPost("", ReleaseAsync)
            .Needs(Right.Release)
            .WithName("ReleaseCourse")
            .WithSummary("Makes the next version from the draft. Learners get it the next time they open the app.")
            .ProducesProblem(StatusCodes.Status400BadRequest);
        releases.MapPost("/{number:int}/live", MakeLiveAsync)
            .Needs(Right.Release)
            .WithName("GoBackToRelease")
            .WithSummary("Makes an earlier version live again. The draft stays as it is.")
            .Produces<ReleaseConflict>(StatusCodes.Status409Conflict);
    }

    private static async Task<Ok<CourseChanges>> GetChangesAsync(
        ReviewRelease review,
        IRecordingStore recordings,
        IRecordingChoices choices,
        ICourseEditor editor,
        CourseEditing editing,
        CancellationToken cancellationToken)
    {
        var next = await review.ExecuteAsync(cancellationToken);
        var changes = review.Compare(next);
        var spoken = (await recordings.ListSpokenAsync(cancellationToken)).ToDictionary(recording => recording.Text);
        var newOnes = await choices.CountNewAsync(cancellationToken);
        var editors = await editor.FindLastEditorsAsync(cancellationToken);
        return TypedResults.Ok(new CourseChanges(
            next.Live is { } live ? new LiveVersion(live.Number, live.Since) : null,
            next.Seen,
            next.IsSame,
            [
                .. changes.Lines.Where(each => each.Line.Change != LineChange.None)
                    .Select(each => ToChange(each.Line, each.Waits, isGone: false)),
                .. changes.Gone.Select(line => ToChange(line, waits: false, isGone: true)),
            ],
            [
                .. changes.Topics.Select(topic => new ChangedTopic(
                    topic.Id, topic.Plan.Name, topic.Plan.Translation, topic.State, topic.Changes)),
            ],
            changes.NewWords,
            [.. next.Check.Problems.Select(problem => new ReleaseProblem(problem.Id, problem.Message))],
            await editing.FindStateAsync(cancellationToken)));

        CourseChange ToChange(ComparedLine line, bool waits, bool isGone) => new(
            line.ToLine(spoken, newOnes),
            line.Live?.Lithuanian.First(),
            line.Differences,
            editors.GetValueOrDefault(line.Written.Id),
            waits,
            isGone);
    }

    private static async Task<Ok<IReadOnlyList<ReleaseSummary>>> ListReleasesAsync(
        IReleaseStore releases, CancellationToken cancellationToken) =>
        TypedResults.Ok(await releases.ListAsync(cancellationToken));

    private static async Task<Results<Ok<ReleaseDone>, Conflict<ReleaseConflict>, ProblemHttpResult>> ReleaseAsync(
        ReleaseRequest request, HttpContext context, ReleaseCourse release, CancellationToken cancellationToken)
    {
        var note = request.Note?.Trim();
        // Postgres can't keep a zero.
        if (note?.Length > MostLettersOfNote || note?.Contains('\0', StringComparison.Ordinal) == true)
        {
            return TypedResults.Problem(
                $"A note is text with at most {MostLettersOfNote} letters.", statusCode: StatusCodes.Status400BadRequest);
        }

        var by = context.ReadMember().LearnerId;
        return await release.ExecuteAsync(request.Seen, note is "" ? null : note, by, cancellationToken) switch
        {
            CourseReleased done => TypedResults.Ok(new ReleaseDone(done.Number)),
            // The answer to the first try got lost, or someone else was a moment faster with the same.
            CourseUnchanged same => TypedResults.Ok(new ReleaseDone(same.Number)),
            _ => TypedResults.Conflict(new ReleaseConflict(IsEditingOff: false)),
        };
    }

    private static async Task<Results<Ok<ReleaseDone>, NotFound>> MakeLiveAsync(
        int number, HttpContext context, MakeReleaseLive makeLive, CancellationToken cancellationToken) =>
        await makeLive.ExecuteAsync(number, context.ReadMember().LearnerId, cancellationToken)
            ? TypedResults.Ok(new ReleaseDone(number))
            : TypedResults.NotFound();
}

/// <param name="Live">Null before the first release.</param>
/// <param name="Seen">To send back with a release, so that nothing goes out that nobody saw. Null when there are problems.</param>
/// <param name="IsSame">Learners have all of it already, so there's nothing to release.</param>
/// <param name="Lines">In the order in which learners meet them, also the ones that wait.</param>
/// <param name="Topics">The ones that learners don't have yet, and the ones with another text.</param>
/// <param name="NewWords">Words that someone allowed since the live version. Learners don't see them.</param>
/// <param name="Problems">What stops the release.</param>
internal sealed record CourseChanges(
    LiveVersion? Live,
    string? Seen,
    bool IsSame,
    IReadOnlyList<CourseChange> Lines,
    IReadOnlyList<ChangedTopic> Topics,
    IReadOnlyList<string> NewWords,
    IReadOnlyList<ReleaseProblem> Problems,
    EditingState Editing);

internal sealed record LiveVersion(int Number, DateTimeOffset Since);

/// <param name="Live">The Lithuanian that learners have now. Null for a new line.</param>
/// <param name="Changes">What learners have now, and what they get. Empty when only one of the two is there.</param>
/// <param name="By">Who changed it last. Null when it came from git, or when their account was erased.</param>
/// <param name="Waits">The next release leaves it as it is: it isn't ready, or its new topic isn't.</param>
/// <param name="IsGone">The draft doesn't have the line at all any more, so it can't be brought back.</param>
internal sealed record CourseChange(
    AdminLine Line, string? Live, IReadOnlyList<FieldChange> Changes, string? By, bool Waits, bool IsGone);

/// <param name="State">Live when only its text is another one.</param>
/// <param name="Changes">What learners read now, and what they get. Empty for a new one.</param>
internal sealed record ChangedTopic(
    string Id, string Name, string Translation, TopicState State, IReadOnlyList<FieldChange> Changes);

/// <param name="Id">Of a line or a topic.</param>
internal sealed record ReleaseProblem(string Id, string Message);

internal sealed record ReleaseRequest(
    string Seen, [property: Description("What's new, for the others in the panel.")] string? Note);

internal sealed record ReleaseDone(int Number);

/// <summary>Why nothing was released.</summary>
/// <param name="IsEditingOff">The course still comes from git here. Otherwise someone has changed the draft.</param>
internal sealed record ReleaseConflict(bool IsEditingOff);
