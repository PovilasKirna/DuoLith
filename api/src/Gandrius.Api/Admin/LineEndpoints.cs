using Gandrius.Api.Course;
using Gandrius.Application.Admin;
using Gandrius.Application.Course;
using Gandrius.Application.Recordings;
using Gandrius.Domain.Course;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Gandrius.Api.Admin;

internal static class LineEndpoints
{
    /// <summary>The draft: the course as the next release will have it, unless someone changes it again.</summary>
    public static void MapLines(this IEndpointRouteBuilder admin)
    {
        admin.MapGet("/lines", GetLinesAsync)
            .Needs(Right.CheckLines)
            .WithName("GetLines")
            .WithSummary("Every line of the draft in the order of the path, with the recording it plays now.");
        admin.MapGet("/lines/{id}", GetLineAsync)
            .Needs(Right.EditCourse)
            .WithName("GetLine")
            .WithSummary("One line of the draft, as it's written and as learners will get it.");
        admin.MapPost("/lines/preview", PreviewLineAsync)
            .Needs(Right.EditCourse)
            .WithName("PreviewLine")
            .WithSummary("What the grammar rules and the dictionary make of a line. It saves nothing.")
            .ProducesProblem(StatusCodes.Status400BadRequest);
    }

    private static async Task<Ok<AdminLines>> GetLinesAsync(
        CompareDraft compare, IRecordingStore recordings, IRecordingChoices choices, CancellationToken cancellationToken)
    {
        var compared = await compare.ExecuteAsync(cancellationToken);
        var spoken = (await recordings.ListSpokenAsync(cancellationToken)).ToDictionary(recording => recording.Text);
        var newOnes = await choices.CountNewAsync(cancellationToken);
        return TypedResults.Ok(compared.ToAdminLines(spoken, newOnes));
    }

    private static async Task<Results<Ok<LineResponse>, NotFound>> GetLineAsync(
        string id, CompareDraft compare, ICourseGrammar grammar, CancellationToken cancellationToken)
    {
        var compared = await compare.ExecuteAsync(cancellationToken);
        return compared.Lines.FirstOrDefault(line => line.Written.Id == id) is { } line
            ? TypedResults.Ok(line.ToResponse(compared.Draft, grammar))
            : TypedResults.NotFound();
    }

    private static async Task<Results<Ok<LinePreview>, ProblemHttpResult>> PreviewLineAsync(
        PreviewRequest request, PreviewLine preview, ICourseGrammar grammar, CancellationToken cancellationToken)
    {
        if (!CourseId.IsValid(request.Id) || !request.Line.TryRead(out var content))
        {
            return TypedResults.Problem(WrittenLine.Limits, statusCode: StatusCodes.Status400BadRequest);
        }

        var (finished, problems) = await preview.ExecuteAsync(request.Id, content, cancellationToken);
        return TypedResults.Ok(new LinePreview(
            finished is null ? null : new ReleasedLine(request.Id, finished).ToItem(), [.. problems.Select(problem => problem.ToResponse(grammar))]));
    }
}
