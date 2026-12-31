using System.ComponentModel;
using System.Text.Json.Serialization;
using Gandrius.Application.Course;
using Gandrius.Application.Reports;
using Gandrius.Domain.Course;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Gandrius.Api.Reports;

internal static class ReportEndpoints
{
    /// <summary>For learners who found a mistake in the course. See docs/design/front-and-practice.md.</summary>
    public static void MapReports(this IEndpointRouteBuilder routes) =>
        routes.MapPost("/reports", SaveReportAsync)
            .WithTags("Reports")
            .WithName("SaveReport")
            .WithSummary("Says that a line has a mistake. It doesn't note who said it. Sending it again changes nothing.")
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status403Forbidden)
            .ProducesProblem(StatusCodes.Status429TooManyRequests);

    private static async Task<Results<NoContent, ProblemHttpResult>> SaveReportAsync(
        SentReport sent,
        HttpContext context,
        IReleaseStore releases,
        IReportStore reports,
        ReportLimit limit,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        if (sent.Id == Guid.Empty || !CourseId.IsValid(sent.Exercise) || !Enum.IsDefined(sent.Problem))
        {
            return Problem(StatusCodes.Status400BadRequest, "A report needs an id, a kind of exercise and what's wrong.");
        }

        // Before looking for the line, which can take a query.
        if (!limit.Allows(context.Connection.RemoteIpAddress))
        {
            return Problem(StatusCodes.Status429TooManyRequests, "Too many reports from this address. Try again later.");
        }

        var release = await releases.FindAsync(sent.CourseVersion, cancellationToken);
        if (release?.Course.FindLine(sent.LineId) is null)
        {
            return Problem(StatusCodes.Status400BadRequest, "That version of the course has no such line.");
        }

        var report = new Report(sent.Id, sent.LineId, sent.Exercise, sent.Problem, sent.CourseVersion, sent.AnswerId);
        await reports.SaveAsync(report, clock.GetUtcNow(), cancellationToken);
        return TypedResults.NoContent();
    }

    private static ProblemHttpResult Problem(int status, string detail) =>
        TypedResults.Problem(detail, statusCode: status);
}

/// <param name="Id">Made by the browser, so that sending it twice counts once.</param>
internal sealed record SentReport(
    Guid Id,
    string LineId,
    [property: Description("The kind of exercise, as in an answer.")] string Exercise,
    [property: JsonConverter(typeof(JsonStringEnumConverter<ReportedProblem>))]
    [property: Description("What's wrong: their answer should be right, or a mistake in the sound or in one of the texts.")]
    ReportedProblem Problem,
    int CourseVersion,
    [property: Description("The id of the event with the answer it's about.")] Guid? AnswerId = null);
