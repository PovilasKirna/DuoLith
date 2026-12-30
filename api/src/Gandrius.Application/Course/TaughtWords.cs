using Gandrius.Domain.Grammar.Nouns;
using Gandrius.Domain.Grammar.Verbs;

namespace Gandrius.Application.Course;

/// <summary>
/// The words that the course has taught so far. Knowing one form is knowing them all, except with "ne" in front of a verb:
/// saying no has to be taught too.
/// </summary>
/// <param name="verbs">The dictionary has "gerti", "geria" and "gėrė" apart. This says that they're one word.</param>
internal sealed class TaughtWords(ICourseGrammar grammar, IEnumerable<PrincipalParts> verbs)
{
    private readonly HashSet<string> _added = [];

    /// <summary>Words, and the dictionary's entries for them.</summary>
    private readonly HashSet<string> _taught = [];

    /// <summary>
    /// The forms of a word that the dictionary has in more than one entry. Only the entries of a verb's principal parts are
    /// here: "geri" is a form of gerti, but its entries include that of geras.
    /// </summary>
    private readonly List<HashSet<string>> _families =
    [
        .. verbs.SelectMany(verb => new[]
        {
            FamilyOf(verb, form => form, grammar),
            verb.WithoutReflexive is { } plain
                ? FamilyOf(plain, Verb.NegateReflexive, grammar)
                : FamilyOf(verb, Verb.Negate, grammar),
        }),
        .. Noun.Irregular.Select(noun => noun.AllForms.ToHashSet()),
    ];

    public void Add(IEnumerable<string> words)
    {
        foreach (var word in words.Where(_added.Add))
        {
            var names = NamesOf(word).ToList();
            _taught.UnionWith(names);
            _taught.UnionWith(_families.Where(family => family.Overlaps(names)).SelectMany(family => family));
        }
    }

    public bool Has(string word) => _taught.Overlaps(NamesOf(word));

    private static HashSet<string> FamilyOf(PrincipalParts parts, Func<string, string> change, ICourseGrammar grammar)
    {
        var principal = new[] { parts.Infinitive, parts.Present, parts.Past }.Select(change).ToList();
        var forms = Verb.Conjugate(parts).Value?.AllForms.Select(change) ?? [];
        return [.. principal, .. principal.SelectMany(grammar.EntriesOf), .. forms];
    }

    private IEnumerable<string> NamesOf(string word) => grammar.EntriesOf(word).Prepend(word);
}
