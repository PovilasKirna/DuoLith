namespace Gandrius.Application.Insights;

/// <summary>What learners do, counted. Never who.</summary>
public interface IInsights
{
    /// <summary>Only weeks in which someone did something, in any order.</summary>
    /// <param name="from">A Monday.</param>
    Task<IReadOnlyList<LearningWeek>> ListWeeksAsync(DateOnly from, CancellationToken cancellationToken);

    /// <summary>How each line does in each kind of exercise, the hardest first. Only answers to the line as it is now count.</summary>
    /// <param name="from">Null for all of them.</param>
    /// <param name="fewestTries">Lines with fewer are left out.</param>
    /// <param name="fewestPeople">So many have to have made a mistake before it's shown.</param>
    Task<IReadOnlyList<LineTries>> ListLinesAsync(
        DateTimeOffset? from, int fewestTries, int fewestPeople, CancellationToken cancellationToken);

    /// <summary>The same for all kinds of exercise together, in any order.</summary>
    Task<IReadOnlyList<FirstTries>> CountFirstTriesAsync(int fewestTries, CancellationToken cancellationToken);
}

/// <param name="Monday">When it began. Weeks are those of UTC.</param>
/// <param name="FirstTries">Answers, without the ones to something that was wrong earlier in the same lesson.</param>
public sealed record LearningWeek(
    DateOnly Monday,
    int Learners,
    int NewLearners,
    int BackFromLastWeek,
    int LessonsFinished,
    int FirstTries,
    int FirstTriesRight);

/// <param name="Count">How many there were.</param>
public sealed record FirstTries(string LineId, int Count, int Right);

/// <param name="Mistake">
/// The wrong answer that most people gave. It's the id of a line where learners pick a picture or a meaning.
/// </param>
public sealed record LineTries(string LineId, string Exercise, int FirstTries, int FirstTriesRight, string? Mistake);
