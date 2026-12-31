using System.ComponentModel;
using Gandrius.Application.Admin;
using Gandrius.Application.Course;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Gandrius.Api.Admin;

internal static class TopicEndpoints
{
    private const string Limits = "A topic has a name and its English, at most 200 letters in each text, and 1 to 10 lessons.";

    /// <summary>Making topics in the draft, and changing them.</summary>
    public static void MapTopics(this IEndpointRouteBuilder admin)
    {
        var topics = admin.MapGroup("/topics").RefuseWhenOff(new TopicConflict(TopicProblem.EditingOff));
        topics.MapPost("", AddTopicAsync)
            .Needs(Right.EditCourse)
            .WithName("AddTopic")
            .WithSummary("Makes a topic. The answer has its id, which never changes. Learners get it once all of it is ready.")
            .ProducesProblem(StatusCodes.Status400BadRequest);
        topics.MapPut("/{id}", ChangeTopicAsync)
            .Needs(Right.EditCourse)
            .WithName("ChangeTopic")
            .WithSummary("Changes a topic. Its place and its number of lessons only while learners don't have it.")
            .ProducesProblem(StatusCodes.Status400BadRequest);
    }

    private static async Task<Results<Ok<TopicMade>, Conflict<TopicConflict>, ProblemHttpResult>> AddTopicAsync(
        WrittenTopic request,
        HttpContext context,
        ITopicEditor editor,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        if (!request.IsFilledIn || !request.HasFewLessons)
        {
            return NotReadable();
        }

        return await editor.AddAsync(
            request.ToPlan(), context.ReadMember().LearnerId, clock.GetUtcNow(), cancellationToken) is { } id
            ? TypedResults.Ok(new TopicMade(id))
            : TypedResults.Conflict(new TopicConflict(TopicProblem.NotPossible));
    }

    private static async Task<Results<NoContent, NotFound, Conflict<TopicConflict>, ProblemHttpResult>> ChangeTopicAsync(
        string id,
        ChangeTopicRequest request,
        HttpContext context,
        ITopicEditor editor,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        // One that is only planned has no lessons yet, and its name can still change.
        if (!request.Topic.IsFilledIn || !(request.Topic.HasFewLessons || request.Topic.Lessons == request.Seen.Lessons))
        {
            return NotReadable();
        }

        var by = context.ReadMember().LearnerId;
        return await editor.ChangeAsync(
            id, request.Seen.ToPlan(), request.Topic.ToPlan(), by, clock.GetUtcNow(), cancellationToken) switch
        {
            TopicEditResult.Done => TypedResults.NoContent(),
            TopicEditResult.NotFound => TypedResults.NotFound(),
            TopicEditResult.ChangedSince => TypedResults.Conflict(new TopicConflict(TopicProblem.ChangedSince)),
            _ => TypedResults.Conflict(new TopicConflict(TopicProblem.NotPossible)),
        };
    }

    private static ProblemHttpResult NotReadable() =>
        TypedResults.Problem(Limits, statusCode: StatusCodes.Status400BadRequest);
}

/// <param name="Name">In Lithuanian.</param>
/// <param name="Grammar">What it teaches, in English. Can be empty.</param>
/// <param name="After">The topic before it in the same level. Null when it's the first one.</param>
/// <param name="Lessons">How many it has.</param>
internal sealed record WrittenTopic(string Name, string Translation, string Grammar, int Level, string? After, int Lessons)
{
    public bool IsFilledIn =>
        new[] { Name, Translation }.All(text => !string.IsNullOrWhiteSpace(text))
        && new[] { Name, Translation, Grammar }.All(text =>
            text.Length <= LineLimits.MostLetters && !text.Contains('\0', StringComparison.Ordinal));

    /// <summary>At least one, and not too many.</summary>
    public bool HasFewLessons => Lessons is >= 1 and <= TopicPlan.MostLessons;

    public TopicPlan ToPlan() => new(Tidy(Name), Tidy(Translation), Tidy(Grammar), Level, After, Lessons);

    private static string Tidy(string text) => text.Trim().Normalize();
}

/// <param name="Seen">The topic as it was on the screen.</param>
internal sealed record ChangeTopicRequest(WrittenTopic Seen, WrittenTopic Topic);

internal sealed record TopicMade(string Id);

/// <summary>Why nothing was saved.</summary>
internal sealed record TopicConflict(TopicProblem Problem);

[Description("Editing-off: the course still comes from git here. Not-possible: there's no such place, a lesson that would go has lines, or learners have had the topic already.")]
internal enum TopicProblem
{
    EditingOff,
    ChangedSince,
    NotPossible,
}
