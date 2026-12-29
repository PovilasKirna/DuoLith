namespace Gandrius.Domain.Grammar.Rules;

/// <summary>What a drill teaches. The course names a rule for every drill, and <see cref="RuleBook"/> lists them all.</summary>
public abstract record GrammarRule
{
    private GrammarRule(string name) => Name = name;

    /// <summary>The name the course uses, such as <c>prie</c> or <c>person</c>.</summary>
    public string Name { get; }

    /// <summary>Something in the sentence asks for a case.</summary>
    /// <param name="Reason">Why, in words for the learner.</param>
    /// <param name="Cue">What to look for in the sentence.</param>
    public sealed record Government(string Name, GrammaticalCase Case, string Reason, Cue Cue) : GrammarRule(Name);

    /// <summary>A word such as vakar (yesterday) decides the tense.</summary>
    public sealed record TimeWord(string Name, Tense Tense, string Reason) : GrammarRule(Name);

    /// <summary>The subject decides the person.</summary>
    public sealed record Subject() : GrammarRule("person");

    public sealed record Command() : GrammarRule("command");

    public sealed record UsedTo() : GrammarRule("used");

    public sealed record Would() : GrammarRule("would");

    /// <summary>After a verb such as noriu (I want), the next verb stays in the infinitive.</summary>
    public sealed record Infinitive() : GrammarRule("infinitive");

    /// <summary>An adjective takes the gender, number and case of its noun.</summary>
    public sealed record Agreement() : GrammarRule("agree");

    public sealed record Comparison(string Name, Degree Degree) : GrammarRule(Name);
}
