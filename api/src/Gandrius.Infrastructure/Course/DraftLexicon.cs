using Gandrius.Domain.Course;

namespace Gandrius.Infrastructure.Course;

/// <summary>The only row of its table: the draft has one lexicon.</summary>
internal sealed class DraftLexicon(CourseLexicon lexicon)
{
    public int Id { get; private set; } = 1;

    public CourseLexicon Lexicon { get; set; } = lexicon;
}
