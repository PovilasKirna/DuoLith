using Gandrius.Application.Course;
using Gandrius.Domain.Course;

namespace Gandrius.Infrastructure.Grammar;

/// <summary>
/// Joins the course to the grammar rules in Gandrius.Domain.Grammar. Those rules aren't in this branch yet, so for now
/// it refuses to work rather than let an unchecked course through.
/// </summary>
internal sealed class GrammarRulesAdapter : ICourseGrammar
{
    private const string NotConnected = "The grammar rules aren't connected yet, so the course can't be released.";

    public DrillExpansion Expand(string lineId, FramedDrill drill, Lexicon lexicon) =>
        throw new NotSupportedException(NotConnected);

    public bool IsWord(string word) => throw new NotSupportedException(NotConnected);
}
