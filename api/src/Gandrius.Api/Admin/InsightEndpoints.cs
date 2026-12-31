using Gandrius.Application.Admin;
using Gandrius.Application.Insights;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Gandrius.Api.Admin;

internal static class InsightEndpoints
{
    private const int MostWeeks = 100;

    public static void MapInsights(this IEndpointRouteBuilder admin)
    {
        admin.MapGet("/insights/weeks", GetWeeksAsync)
            .Needs(Right.SeeInsights)
            .WithName("GetWeeks")
            .WithSummary("The last eight weeks and the one that isn't over yet, the oldest first.");
        admin.MapGet("/insights/lines", GetLinesAsync)
            .Needs(Right.SeeInsights)
            .WithName("GetHardLines")
            .WithSummary($"How often the first try is right for each line and kind of exercise, the hardest first. A line with fewer than {ReadInsights.FewestTries} first tries isn't there.")
            .ProducesProblem(StatusCodes.Status400BadRequest);
        admin.MapGet("/insights/first-tries", GetFirstTriesAsync)
            .Needs(Right.SeeInsights)
            .WithName("GetFirstTries")
            .WithSummary($"How often the first try is right for each line, in all kinds of exercise together. A line with fewer than {ReadInsights.FewestTries} first tries isn't there.");
    }

    private static async Task<Ok<IReadOnlyList<WeekResponse>>> GetWeeksAsync(
        ReadInsights insights, CancellationToken cancellationToken) =>
        TypedResults.Ok<IReadOnlyList<WeekResponse>>(
        [
            .. (await insights.ListWeeksAsync(cancellationToken)).Select(week => new WeekResponse(
                week.Monday,
                week.Learners,
                week.NewLearners,
                week.BackFromLastWeek,
                week.LessonsFinished,
                week.FirstTries < ReadInsights.FewestTries ? null : PercentOf(week.FirstTriesRight, week.FirstTries))),
        ]);

    /// <param name="weeks">How many full weeks count, next to this one. Without it, everything counts.</param>
    private static async Task<Results<Ok<IReadOnlyList<HardLineResponse>>, ProblemHttpResult>> GetLinesAsync(
        int? weeks, ReadInsights insights, CancellationToken cancellationToken)
    {
        if (weeks is < 0 or > MostWeeks)
        {
            return TypedResults.Problem(
                $"It's a number of weeks up to {MostWeeks}.", statusCode: StatusCodes.Status400BadRequest);
        }

        return TypedResults.Ok<IReadOnlyList<HardLineResponse>>(
        [
            .. (await insights.ListLinesAsync(weeks, cancellationToken)).Select(each => new HardLineResponse(
                each.Line.Id,
                each.Line.Content.Lithuanian.First(),
                each.Line.Content.Translation,
                each.Topic.Name,
                each.Level,
                each.Tries.Exercise,
                each.Tries.FirstTries,
                PercentOf(each.Tries.FirstTriesRight, each.Tries.FirstTries),
                each.Mistake)),
        ]);
    }

    private static async Task<Ok<IReadOnlyList<FirstTriesResponse>>> GetFirstTriesAsync(
        ReadInsights insights, CancellationToken cancellationToken) =>
        TypedResults.Ok<IReadOnlyList<FirstTriesResponse>>(
        [
            .. from line in await insights.CountFirstTriesAsync(cancellationToken)
               select new FirstTriesResponse(line.LineId, PercentOf(line.Right, line.Count)),
        ]);

    private static int PercentOf(int part, int all) => (int)Math.Round(100.0 * part / all, MidpointRounding.AwayFromZero);
}

/// <param name="Monday">When the week began.</param>
/// <param name="PercentRight">How often the first try was right. Null when there were too few to say.</param>
internal sealed record WeekResponse(
    DateOnly Monday, int Learners, int NewLearners, int BackFromLastWeek, int LessonsFinished, int? PercentRight);

/// <param name="Id">Of the line.</param>
internal sealed record FirstTriesResponse(string Id, int PercentRight);

/// <summary>A line as learners have it now, in one kind of exercise.</summary>
/// <param name="Topic">Its Lithuanian name.</param>
/// <param name="Mistake">The most common one. Null when hardly anybody made the same.</param>
internal sealed record HardLineResponse(
    string Id,
    string Lt,
    string En,
    string Topic,
    int Level,
    string Exercise,
    int FirstTries,
    int PercentRight,
    string? Mistake);
