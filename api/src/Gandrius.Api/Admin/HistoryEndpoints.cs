using System.ComponentModel;
using Gandrius.Application.Admin;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Gandrius.Api.Admin;

internal static class HistoryEndpoints
{
    /// <summary>Who did what in the panel. Nothing here can change it.</summary>
    public static void MapHistory(this IEndpointRouteBuilder admin) =>
        admin.MapGet("/history", GetHistoryAsync)
            .Needs(Right.SeeHistory)
            .WithName("GetHistory")
            .WithSummary("Who changed what, with the newest first, and a page at a time.")
            .ProducesProblem(StatusCodes.Status400BadRequest);

    private static async Task<Results<Ok<HistoryPage>, ProblemHttpResult>> GetHistoryAsync(
        [Description("It's course, releases or people. Without it, everything.")] string? part,
        [Description("Each word has to be in a line, a topic or a name.")] string? words,
        [Description("From the page before this one.")] DateTimeOffset? before,
        [Description("Where a day begins, such as Europe/Vilnius. Without it, in UTC.")] string? zone,
        IPanelHistory history,
        CancellationToken cancellationToken)
    {
        HistoryPart? only = null;
        if (part is not null)
        {
            // From an address, the framework reads only names with the capitals of the code.
            if (!Enum.TryParse<HistoryPart>(part, ignoreCase: true, out var read) || !Enum.IsDefined(read))
            {
                return TypedResults.Problem($"There's no part {part}.", statusCode: StatusCodes.Status400BadRequest);
            }

            only = read;
        }

        var days = TimeZoneInfo.Utc;
        if (zone is not null && !TimeZoneInfo.TryFindSystemTimeZoneById(zone, out days))
        {
            return TypedResults.Problem("There's no such time zone.", statusCode: StatusCodes.Status400BadRequest);
        }

        return TypedResults.Ok(await history.ReadAsync(only, words, before, days, cancellationToken));
    }
}
