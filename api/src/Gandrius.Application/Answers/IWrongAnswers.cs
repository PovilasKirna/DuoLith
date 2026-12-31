namespace Gandrius.Application.Answers;

/// <summary>What learners answered and got marked as wrong, and what the panel made of it.</summary>
public interface IWrongAnswers
{
    /// <summary>
    /// The Lithuanian that several people gave for the line as it is now, with the most people first. Only where a line can
    /// have other right answers: not what they wrote after hearing it, and not what they picked.
    /// </summary>
    Task<IReadOnlyList<WrongAnswer>> ListAsync(int fewestPeople, CancellationToken cancellationToken);

    /// <summary>With the newest first.</summary>
    Task<IReadOnlyList<AnswerDecision>> ListDecisionsAsync(CancellationToken cancellationToken);

    /// <summary>Accepting it adds it to the line in the draft, so learners get it with the next release.</summary>
    Task<DecisionResult> DecideAsync(NewDecision decision, CancellationToken cancellationToken);
}

/// <param name="Given">As most of them wrote it. Capitals, commas and the like can differ.</param>
/// <param name="People">How many. It's never said who.</param>
public sealed record WrongAnswer(string LineId, string Given, IReadOnlyList<string> Exercises, int People);

/// <param name="By">Their name in the panel. Null when their account was erased.</param>
public sealed record AnswerDecision(string LineId, string Given, bool IsAccepted, string? By, DateTimeOffset At);

/// <param name="Version">The line that was on the screen. An answer that is right for one sentence can be wrong for another.</param>
public sealed record NewDecision(string LineId, uint Version, string Given, bool IsAccepted, Guid By, DateTimeOffset At);

public enum DecisionResult
{
    Done,

    /// <summary>There's no such line, or it can only have one right answer.</summary>
    NotFound,

    /// <summary>It can't be wrong while the draft says that it's right.</summary>
    AlreadyRight,

    /// <summary>The line isn't the one that was on the screen.</summary>
    ChangedSince,

    /// <summary>With this answer, the line would be more than an editor may write.</summary>
    TooMuch,
}
