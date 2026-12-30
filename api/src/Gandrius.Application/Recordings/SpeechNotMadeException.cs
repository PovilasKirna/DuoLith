namespace Gandrius.Application.Recordings;

/// <param name="reason">For the log. It never has the key in it.</param>
public sealed class SpeechNotMadeException(SpeechProblem problem, string reason)
    : Exception($"The speech wasn't made: {reason}")
{
    public SpeechProblem Problem { get; } = problem;
}

public enum SpeechProblem
{
    /// <summary>The key's own limit is reached, or the account has no credits left. Nothing was spent.</summary>
    NoCredits,

    /// <summary>It said no. Nothing was spent.</summary>
    Refused,

    /// <summary>No answer. It may have cost something all the same.</summary>
    NoAnswer,
}
