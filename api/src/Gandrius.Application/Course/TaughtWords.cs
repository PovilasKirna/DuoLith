using Gandrius.Domain.Grammar.Verbs;

namespace Gandrius.Application.Course;

/// <summary>
/// The words that the course has taught so far. Knowing one form is knowing them all, except with "ne" in front of a verb:
/// saying no has to be taught too.
/// </summary>
/// <param name="verbs">The dictionary has "gerti", "geria" and "gėrė" apart. This says that they're one word.</param>
internal sealed class TaughtWords(ICourseGrammar grammar, IEnumerable<PrincipalParts> verbs)
{
    private readonly HashSet<string> _words = [];
    private readonly HashSet<string> _entries = [];

    private readonly List<HashSet<string>> _verbs =
    [
        .. from verb in verbs
           from no in (string[])["", "ne"]
           select new[] { verb.Infinitive, verb.Present, verb.Past }
               .SelectMany(part => grammar.EntriesOf(no + part)).ToHashSet(),
    ];

    public void Add(IEnumerable<string> words)
    {
        foreach (var word in words.Where(_words.Add))
        {
            var entries = grammar.EntriesOf(word).ToList();
            _entries.UnionWith(entries);
            _entries.UnionWith(_verbs.Where(verb => verb.Overlaps(entries)).SelectMany(verb => verb));
        }
    }

    public bool Has(string word) => _words.Contains(word) || _entries.Overlaps(grammar.EntriesOf(word));
}
