using System.Collections.Frozen;
using Gandrius.Domain.Grammar.Nouns;
using Gandrius.Domain.Grammar.Verbs;

namespace Gandrius.Domain.Grammar;

/// <summary>What the rules can't work out from spelling alone: the principal parts of verbs, and misleading genders.</summary>
public sealed class Lexicon
{
    private readonly FrozenDictionary<string, PrincipalParts> _verbs;
    private readonly FrozenDictionary<string, Gender> _genders;

    /// <param name="verbs">The verbs the course may use, each listed once.</param>
    /// <param name="genders">Nouns whose gender doesn't follow from the ending.</param>
    public Lexicon(IEnumerable<PrincipalParts> verbs, IEnumerable<KeyValuePair<string, Gender>> genders)
    {
        _verbs = verbs
            .ToDictionary(verb => Spelling.Compose(verb.Infinitive), StringComparer.Ordinal)
            .ToFrozenDictionary(StringComparer.Ordinal);
        _genders = genders
            .ToDictionary(noun => Spelling.Compose(noun.Key), noun => noun.Value, StringComparer.Ordinal)
            .ToFrozenDictionary(StringComparer.Ordinal);
    }

    public GrammarResult<Verb> FindVerb(string infinitive) =>
        _verbs.TryGetValue(Spelling.Compose(infinitive), out PrincipalParts? parts)
            ? Verb.Conjugate(parts)
            : new GrammarError.VerbNotInLexicon(infinitive);

    public GrammarResult<Noun> FindNoun(string lemma) =>
        Noun.Decline(lemma, _genders.TryGetValue(Spelling.Compose(lemma), out Gender gender) ? gender : null);
}
