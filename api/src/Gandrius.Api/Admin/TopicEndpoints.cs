using System.ComponentModel;
using Gandrius.Application.Admin;
using Gandrius.Application.Course;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Gandrius.Api.Admin;

internal static class TopicEndpoints
{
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
        topics.MapPost("/{id}/lines", AddLinesAsync)
            .Needs(Right.EditCourse)
            .WithName("AddLines")
            .WithSummary("Puts many lines into a topic, all of them or none. They wait until someone says that they're ready.")
            .ProducesProblem(StatusCodes.Status400BadRequest);
        topics.MapPost("/{id}/ready", MarkReadyAsync)
            .Needs(Right.EditCourse)
            .WithName("MarkLinesReady")
            .WithSummary("Says that lines of a topic are ready for learners. Only those whose text someone marked as right, and without problems.")
            .ProducesProblem(StatusCodes.Status400BadRequest);
        admin.MapPost("/topics/{id}/lines/preview", PreviewLinesAsync)
            .Needs(Right.EditCourse)
            .WithName("PreviewLines")
            .WithSummary("What the grammar rules and the dictionary make of many lines together. It saves nothing.")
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

    private static async Task<Results<Ok<LinesAdded>, Conflict<TopicConflict>, ProblemHttpResult>> AddLinesAsync(
        string id,
        LineListRequest request,
        HttpContext context,
        ICourseEditor editor,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        if (!request.TryRead(out var lines))
        {
            return NotReadable(LineListRequest.Limits);
        }

        return await editor.AddManyAsync(
            id, lines, context.ReadMember().LearnerId, clock.GetUtcNow(), cancellationToken) is { } ids
            ? TypedResults.Ok(new LinesAdded(ids.Count(each => each is not null)))
            : TypedResults.Conflict(new TopicConflict(TopicProblem.NotPossible));
    }

    private static async Task<Results<Ok<IReadOnlyList<PreviewInList>>, NotFound, ProblemHttpResult>> PreviewLinesAsync(
        string id, LineListRequest request, PreviewList preview, ICourseGrammar grammar, CancellationToken cancellationToken)
    {
        if (!request.TryRead(out var lines))
        {
            return NotReadable(LineListRequest.Limits);
        }

        return await preview.ExecuteAsync(id, lines, cancellationToken) is { } tried
            ? TypedResults.Ok<IReadOnlyList<PreviewInList>>(
                [.. tried.Select(line => new PreviewInList(line.IsNew, [.. line.Problems.Select(problem => problem.ToResponse(grammar))]))])
            : TypedResults.NotFound();
    }

    private static async Task<Results<Ok<LinesReady>, NotFound, Conflict<TopicConflict>, ProblemHttpResult>> MarkReadyAsync(
        string id,
        ReadyRequest request,
        HttpContext context,
        MarkReady markReady,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        if (request.Lines.Count is 0 or > ReadyRequest.MostLines || request.Lines.Any(line => line is null))
        {
            return NotReadable($"At least one line, and at most {ReadyRequest.MostLines}.");
        }

        var (by, at) = (context.ReadMember().LearnerId, clock.GetUtcNow());
        return await markReady.ExecuteAsync(
            id, [.. request.Lines.Select(line => new LineEdit(line.Id, line.Version, by, at))], cancellationToken) is { } number
            ? TypedResults.Ok(new LinesReady(number))
            : TypedResults.NotFound();
    }

    private static ProblemHttpResult NotReadable(string limits = WrittenTopic.Limits) =>
        TypedResults.Problem(limits, statusCode: StatusCodes.Status400BadRequest);
}

/// <param name="Name">In Lithuanian.</param>
/// <param name="Grammar">What it teaches, in English. Can be empty.</param>
/// <param name="After">The topic before it in the same level. Null when it's the first one.</param>
/// <param name="Lessons">How many it has.</param>
internal sealed record WrittenTopic(string Name, string Translation, string Grammar, int Level, string? After, int Lessons)
{
    public const string Limits = "A topic has a name and its English, at most 200 letters in each text, and 1 to 10 lessons.";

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

internal sealed record LineListRequest(IReadOnlyList<LineInList> Lines)
{
    public const string Limits =
        "A list has 1 to 200 lines, but no drills with their own choices. Only phrases and talks go into Practice, and talks only there. " + WrittenLine.Limits;

    private const int MostLines = 200;

    /// <returns>False when something is empty, too long, or of a kind that needs the form for a single line.</returns>
    public bool TryRead(out IReadOnlyList<PlacedLine> lines)
    {
        List<PlacedLine> read = [];
        lines = read;
        // The framework lets a null through inside a list.
        if (Lines.Count is 0 or > MostLines || Lines.Any(line => line is null))
        {
            return false;
        }

        foreach (var placed in Lines)
        {
            var (lesson, isPractice, line) = placed;
            if (!placed.IsInTheRightPlace || line is HandDrill || !line.TryRead(out var content))
            {
                return false;
            }

            read.Add(new PlacedLine(lesson, isPractice, content));
        }

        return true;
    }
}

/// <param name="Lesson">From 1.</param>
/// <param name="IsPractice">For the Practice sentences after that lesson, not for the lesson itself.</param>
internal sealed record LineInList(int Lesson, bool IsPractice, WrittenLine Line)
{
    internal bool IsInTheRightPlace => IsPractice ? Line is WrittenPhrase or WrittenTalk : Line is not WrittenTalk;
}

/// <param name="Number">Without those that their lesson had already.</param>
internal sealed record LinesAdded(int Number);

internal sealed record ReadyRequest(IReadOnlyList<LineVersion> Lines)
{
    public const int MostLines = 500;
}

/// <param name="Version">The one that was on the screen. A line that has changed since stays as it is.</param>
internal sealed record LineVersion(string Id, uint Version);

/// <param name="Number">How many of them are ready now.</param>
internal sealed record LinesReady(int Number);

/// <param name="IsNew">False when the lesson has it already. Then it isn't added again.</param>
internal sealed record PreviewInList(bool IsNew, IReadOnlyList<LineProblem> Problems);

/// <summary>Why nothing was saved.</summary>
internal sealed record TopicConflict(TopicProblem Problem);

[Description("Editing-off: the course still comes from git here. Not-possible: there's no such place, a lesson that would go has lines, or learners have had the topic already.")]
internal enum TopicProblem
{
    EditingOff,
    ChangedSince,
    NotPossible,
}
