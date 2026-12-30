namespace Gandrius.Domain.Grammar.Verbs;

/// <summary>
/// The three forms a learner has to memorise for each verb: skaityti, skaito, skaitė. Every other form follows from
/// them, so dictionaries list verbs this way.
/// </summary>
/// <param name="Infinitive">In -ti, or -tis if the verb is reflexive.</param>
/// <param name="Present">The third person present.</param>
/// <param name="Past">The third person past.</param>
public sealed record PrincipalParts(string Infinitive, string Present, string Past)
{
    /// <summary>Without the reflexive -s and -si: kelti for keltis. Null if the verb isn't reflexive.</summary>
    public PrincipalParts? WithoutReflexive => this is
    {
        Infinitive: [.. var infinitive, 't', 'i', 's'],
        Present: [.. var present, 's', 'i'],
        Past: [.. var past, 's', 'i'],
    }
        ? new PrincipalParts(infinitive + "ti", present, past)
        : null;
}
