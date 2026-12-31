using Gandrius.Application.Admin;
using Gandrius.Application.Answers;
using Gandrius.Application.Progress;
using Gandrius.Domain.Course;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Gandrius.Api.Admin;

internal static class AnswerEndpoints
{
    public static void MapAnswers(this IEndpointRouteBuilder admin)
    {
        admin.MapGet("/answers", GetAnswersAsync)
            .Needs(Right.SeeInsights)
            .WithName("GetWrongAnswers")
            .WithSummary($"Answers that were marked as wrong but came from at least {ReviewAnswers.FewestPeople} people, and what was decided about earlier ones. Never who gave them.");
        admin.MapPost("/answers/decisions", DecideAsync)
            .Needs(Right.DecideAnswers)
            .WithName("DecideAnswer")
            .WithSummary("Says whether an answer is right. A right one goes into the draft, and learners get it with the next release.")
            .ProducesProblem(StatusCodes.Status400BadRequest);
    }

    private static async Task<Ok<AnswersResponse>> GetAnswersAsync(
        ReviewAnswers review, CourseEditing editing, CancellationToken cancellationToken)
    {
        var (toDecide, decided) = await review.ExecuteAsync(cancellationToken);
        return TypedResults.Ok(new AnswersResponse(
            [
                .. toDecide.Select(each => new WrongAnswerResponse(
                    AnsweredLine.From(each.Line, each.Topic),
                    each.Answer.Given,
                    each.Answer.Exercises,
                    each.Answer.People)),
            ],
            [
                .. decided.Select(each => new DecidedAnswerResponse(
                    AnsweredLine.From(each.Line, each.Topic),
                    each.Decision.Given,
                    each.Decision.IsAccepted,
                    each.Decision.By,
                    each.Decision.At)),
            ],
            await editing.FindStateAsync(cancellationToken)));
    }

    private static async Task<Results<NoContent, NotFound, Conflict<AnswerConflict>, ProblemHttpResult>> DecideAsync(
        DecisionRequest request,
        HttpContext context,
        IWrongAnswers answers,
        CourseEditing editing,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        if (request.Given.Length > Attempt.MaxLength || request.Given.Any(char.IsControl) || !request.Given.Any(char.IsLetterOrDigit))
        {
            return TypedResults.Problem(
                $"An answer is text with at most {Attempt.MaxLength} letters.", statusCode: StatusCodes.Status400BadRequest);
        }

        if (request.IsAccepted && await editing.FindStateAsync(cancellationToken) == EditingState.Off)
        {
            return TypedResults.Conflict(new AnswerConflict(IsEditingOff: true));
        }

        var result = await answers.DecideAsync(
            new NewDecision(
                request.LineId,
                request.Version,
                request.Given,
                request.IsAccepted,
                context.ReadMember().LearnerId,
                clock.GetUtcNow()),
            cancellationToken);
        return result switch
        {
            DecisionResult.Done => TypedResults.NoContent(),
            DecisionResult.AlreadyRight or DecisionResult.ChangedSince =>
                TypedResults.Conflict(new AnswerConflict(IsEditingOff: false)),
            DecisionResult.TooMuch => TypedResults.Problem(WrittenLine.Limits, statusCode: StatusCodes.Status400BadRequest),
            _ => TypedResults.NotFound(),
        };
    }
}

/// <param name="ToDecide">With the most people first.</param>
/// <param name="Decided">With the newest first.</param>
internal sealed record AnswersResponse(
    IReadOnlyList<WrongAnswerResponse> ToDecide, IReadOnlyList<DecidedAnswerResponse> Decided, EditingState Editing);

/// <param name="Exercises">The kinds of exercise it was given in, such as "typing".</param>
/// <param name="People">How many gave it.</param>
internal sealed record WrongAnswerResponse(
    AnsweredLine Line, string Given, IReadOnlyList<string> Exercises, int People);

/// <param name="By">Their name in the panel. Null when their account was erased.</param>
internal sealed record DecidedAnswerResponse(
    AnsweredLine Line, string Given, bool IsAccepted, string? By, DateTimeOffset At);

/// <summary>The line as it is in the draft.</summary>
/// <param name="Version">To send along with a decision.</param>
/// <param name="Topic">Its Lithuanian name.</param>
internal sealed record AnsweredLine(string Id, uint Version, string Lt, string En, string Topic, int Level)
{
    public static AnsweredLine From(Line line, Topic topic) => line.Content is Phrase phrase
        ? new(line.Id, line.Version, phrase.Text, phrase.Translation, topic.Description.Name, topic.LevelNumber)
        : throw new InvalidOperationException($"{line.Id} can only have one right answer");
}

/// <param name="Version">Of the line that was on the screen.</param>
/// <param name="Given">The answer, as the list has it.</param>
internal sealed record DecisionRequest(string LineId, uint Version, string Given, bool IsAccepted);

/// <summary>Why nothing was saved.</summary>
/// <param name="IsEditingOff">
/// The course still comes from git here, so that nobody can add an answer. Otherwise the line has changed in the meantime.
/// </param>
internal sealed record AnswerConflict(bool IsEditingOff);
