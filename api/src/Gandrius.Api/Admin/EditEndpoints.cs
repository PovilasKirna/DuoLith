using System.ComponentModel;
using Gandrius.Application.Admin;
using Gandrius.Application.Course;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Gandrius.Api.Admin;

internal static class EditEndpoints
{
    private const int MostLettersOfWord = 50;

    /// <summary>Changes to the draft. Learners get them with the next release.</summary>
    public static void MapEdits(this IEndpointRouteBuilder admin)
    {
        var edits = admin.MapGroup("").AddEndpointFilter(RefuseWhenOffAsync);
        edits.MapPost("/lines", AddLineAsync)
            .Needs(Right.EditCourse)
            .WithName("AddLine")
            .WithSummary("Puts a new line at the end of a lesson. The answer has its id, which never changes.")
            .Produces<LineConflict>(StatusCodes.Status409Conflict);
        edits.MapPut("/lines/{id}", ChangeLineAsync)
            .Needs(Right.EditCourse)
            .WithName("ChangeLine")
            .WithSummary("Gives a line another text. It can be saved with problems, and those stop the next release.");
        edits.MapDelete("/lines/{id}", TakeOutLineAsync)
            .Needs(Right.EditCourse)
            .WithName("TakeOutLine")
            .WithSummary("Takes a line out of the course. It's kept, so that it can come back.");
        edits.MapPost("/lines/{id}/restore", BringBackLineAsync)
            .Needs(Right.EditCourse)
            .WithName("BringBackLine")
            .WithSummary("Brings a line back to where it was.");
        edits.MapPost("/words", AllowWordAsync)
            .Needs(Right.EditCourse)
            .WithName("AllowWord")
            .WithSummary("Says that a word is right, although the dictionary doesn't have it.")
            .Produces<LineConflict>(StatusCodes.Status409Conflict);
    }

    private static async ValueTask<object?> RefuseWhenOffAsync(
        EndpointFilterInvocationContext context, EndpointFilterDelegate next)
    {
        var request = context.HttpContext;
        var editing = request.RequestServices.GetRequiredService<CourseEditing>();
        return await editing.FindStateAsync(request.RequestAborted) == EditingState.Off
            ? TypedResults.Conflict(new LineConflict(IsEditingOff: true, Line: null))
            : await next(context);
    }

    private static async Task<Results<Ok<LineResponse>, NotFound, ProblemHttpResult>> AddLineAsync(
        NewLineRequest request,
        HttpContext context,
        ICourseEditor editor,
        ReadLine read,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        if (!request.Line.TryRead(out var content))
        {
            return NotReadable();
        }

        var line = new NewLine(request.TopicId, request.Lesson, request.IsPractice, content, request.IsHeld);
        return await editor.AddAsync(line, context.ReadMember().LearnerId, clock.GetUtcNow(), cancellationToken) is { } id
            && await read.FindAsync(id, cancellationToken) is { } added
            ? TypedResults.Ok(added)
            : TypedResults.NotFound();
    }

    private static async Task<Results<Ok<LineResponse>, NotFound, Conflict<LineConflict>, ProblemHttpResult>> ChangeLineAsync(
        string id,
        ChangeLineRequest request,
        HttpContext context,
        ICourseEditor editor,
        ReadLine read,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        if (!request.Line.TryRead(out var content))
        {
            return NotReadable();
        }

        var edit = new LineEdit(id, request.Version, context.ReadMember().LearnerId, clock.GetUtcNow());
        var answer = await AnswerAsync(
            await editor.RewriteAsync(edit, content, request.IsHeld, cancellationToken), id, read, cancellationToken);
        return answer.Result switch
        {
            Ok<LineResponse> done => done,
            Conflict<LineConflict> conflict => conflict,
            _ => TypedResults.NotFound(),
        };
    }

    private static async Task<Results<Ok<LineResponse>, NotFound, Conflict<LineConflict>>> TakeOutLineAsync(
        string id,
        [Description("The one that was on the screen.")] uint version,
        HttpContext context,
        ICourseEditor editor,
        ReadLine read,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        var edit = new LineEdit(id, version, context.ReadMember().LearnerId, clock.GetUtcNow());
        return await AnswerAsync(
            await editor.TakeOutAsync(edit, isOut: true, cancellationToken), id, read, cancellationToken);
    }

    private static async Task<Results<Ok<LineResponse>, NotFound, Conflict<LineConflict>>> BringBackLineAsync(
        string id,
        [Description("The one that was on the screen.")] uint version,
        HttpContext context,
        ICourseEditor editor,
        ReadLine read,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        var edit = new LineEdit(id, version, context.ReadMember().LearnerId, clock.GetUtcNow());
        return await AnswerAsync(
            await editor.TakeOutAsync(edit, isOut: false, cancellationToken), id, read, cancellationToken);
    }

    private static async Task<Results<NoContent, ProblemHttpResult>> AllowWordAsync(
        WordRequest request,
        HttpContext context,
        ICourseEditor editor,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        var word = request.Word.Trim().Normalize();
        if (word.Length is 0 or > MostLettersOfWord || !word.All(char.IsLetter))
        {
            return TypedResults.Problem("That isn't one word.", statusCode: StatusCodes.Status400BadRequest);
        }

        await editor.AllowWordAsync(word, context.ReadMember().LearnerId, clock.GetUtcNow(), cancellationToken);
        return TypedResults.NoContent();
    }

    /// <summary>The line as it is now, whether it was saved or someone else was first.</summary>
    private static async Task<Results<Ok<LineResponse>, NotFound, Conflict<LineConflict>>> AnswerAsync(
        EditResult result, string id, ReadLine read, CancellationToken cancellationToken)
    {
        if (result == EditResult.NotFound || await read.FindAsync(id, cancellationToken) is not { } line)
        {
            return TypedResults.NotFound();
        }

        return result == EditResult.Done
            ? TypedResults.Ok(line)
            : TypedResults.Conflict(new LineConflict(IsEditingOff: false, line));
    }

    private static ProblemHttpResult NotReadable() =>
        TypedResults.Problem(WrittenLine.Limits, statusCode: StatusCodes.Status400BadRequest);
}

/// <param name="Version">The one that was on the screen.</param>
internal sealed record ChangeLineRequest(uint Version, WrittenLine Line, bool IsHeld);

/// <param name="Lesson">From 1.</param>
/// <param name="IsPractice">For the Practice sentences after that lesson, not for the lesson itself.</param>
internal sealed record NewLineRequest(string TopicId, int Lesson, bool IsPractice, WrittenLine Line, bool IsHeld);

internal sealed record WordRequest(string Word);

/// <summary>Why nothing was saved.</summary>
/// <param name="IsEditingOff">The course still comes from git here, so that nobody can change it.</param>
/// <param name="Line">As someone else has just saved it. Null when editing is off.</param>
internal sealed record LineConflict(bool IsEditingOff, LineResponse? Line);
