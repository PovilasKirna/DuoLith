namespace Gandrius.Domain.Grammar.Drills;

/// <summary>The word a learner fills in, and the form it needs.</summary>
internal abstract record Gap
{
    private Gap()
    {
    }

    public sealed record InfinitiveForm(string Verb) : Gap;

    public sealed record VerbForm(string Verb, Tense Tense, Person Person) : Gap;

    public sealed record NounForm(string Noun, GrammaticalCase Case, GrammaticalNumber Number) : Gap;

    public sealed record AdjectiveForm(string Adjective, string Noun, GrammaticalCase Case, GrammaticalNumber Number) : Gap;

    public sealed record ComparedForm(string Adjective, string Noun, Degree Degree, GrammaticalNumber Number) : Gap;

    /// <param name="word">The word in its dictionary form.</param>
    /// <param name="noun">The noun an adjective agrees with.</param>
    /// <param name="form">A code such as <c>inf</c>, <c>gen.pl</c>, <c>fut.1sg</c> or <c>more</c>.</param>
    public static GrammarResult<Gap> Parse(string word, string? noun, string form)
    {
        var unknown = new GrammarError.UnknownForm(form);
        string[] parts = form.Split('.');
        if (parts is [] or [_, _, _, ..])
        {
            return unknown;
        }

        if (form is "inf")
        {
            return new InfinitiveForm(word);
        }

        if (GrammarCodes.ParseTense(parts[0]) is { } tense)
        {
            return parts is [_, var code] && GrammarCodes.ParsePerson(code) is { } person ? new VerbForm(word, tense, person) : unknown;
        }

        if ((parts is [_, var numberCode] ? GrammarCodes.ParseNumber(numberCode) : GrammaticalNumber.Singular) is not { } number)
        {
            return unknown;
        }

        Degree? degree = parts[0] switch
        {
            "more" => Degree.Comparative,
            "most" => Degree.Superlative,
            _ => null,
        };

        return (degree, GrammarCodes.ParseCase(parts[0]), noun) switch
        {
            ({ } compared, _, { } owner) => new ComparedForm(word, owner, compared, number),
            ({ }, _, null) => new GrammarError.ComparisonWithoutNoun(word),
            (_, { } grammaticalCase, { } owner) => new AdjectiveForm(word, owner, grammaticalCase, number),
            (_, { } grammaticalCase, null) => new NounForm(word, grammaticalCase, number),
            _ => unknown,
        };
    }
}
