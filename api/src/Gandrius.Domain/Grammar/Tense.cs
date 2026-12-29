namespace Gandrius.Domain.Grammar;

/// <summary>
/// The six sets of verb forms the course teaches. The imperative and the conditional are moods rather than tenses,
/// but a learner picks a form from all six in the same way.
/// </summary>
public enum Tense
{
    Present,
    Past,
    Future,

    /// <summary>What used to happen again and again: eidavau, I used to go.</summary>
    PastFrequentative,
    Imperative,
    Conditional,
}
