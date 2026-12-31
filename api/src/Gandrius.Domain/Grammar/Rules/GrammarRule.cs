namespace Gandrius.Domain.Grammar.Rules;

/// <summary>What a drill teaches. The course names a rule for every drill, and <see cref="RuleBook"/> lists them all.</summary>
public abstract record GrammarRule
{
    private GrammarRule(string name, string reason) => (Name, Reason) = (name, reason);

    /// <summary>The name the course uses, such as <c>prie</c> or <c>person</c>.</summary>
    public string Name { get; }

    /// <summary>Why the word has this form, in words for a learner or an editor.</summary>
    public string Reason { get; }

    /// <summary>What it teaches, as the first part of the codes in a gap: <c>gen</c>, <c>fut</c> or <c>more</c>.</summary>
    public IReadOnlyList<string> Forms => this switch
    {
        Government rule => [rule.Case.Code()],
        TimeWord rule => [rule.Tense.Code()],
        Subject => [.. new[] { Tense.Present, Tense.Past, Tense.Future }.Select(tense => tense.Code())],
        Command => [Tense.Imperative.Code()],
        UsedTo => [Tense.PastFrequentative.Code()],
        Would => [Tense.Conditional.Code()],
        Infinitive => ["inf"],
        Agreement => [.. Enum.GetValues<GrammaticalCase>().Select(grammaticalCase => grammaticalCase.Code())],
        Comparison rule => [rule.Degree is Degree.Comparative ? "more" : "most"],
        _ => throw new InvalidOperationException($"No forms for {this}"),
    };

    /// <summary>Something in the sentence asks for a case.</summary>
    /// <param name="Cue">What to look for in the sentence.</param>
    /// <param name="Use">What learners know it as. Several rules can share one: all verbs with "ne" are "ne".</param>
    public sealed record Government(string Name, GrammaticalCase Case, string Reason, Cue Cue, string Use)
        : GrammarRule(Name, Reason);

    /// <summary>A word such as vakar (yesterday) decides the tense.</summary>
    public sealed record TimeWord(string Name, Tense Tense, string Reason) : GrammarRule(Name, Reason);

    /// <summary>The subject decides the person.</summary>
    public sealed record Subject() : GrammarRule("person", "The verb ends the way its subject asks for");

    public sealed record Command() : GrammarRule("command", "Telling someone to do something has its own ending");

    public sealed record UsedTo() : GrammarRule("used", "What someone used to do has -dav-");

    public sealed record Would() : GrammarRule("would", "What someone would do has its own endings");

    /// <summary>After a verb such as noriu (I want), the next verb stays in the infinitive.</summary>
    public sealed record Infinitive() : GrammarRule("infinitive", "After a verb such as noriu (I want), the next verb stays in the infinitive");

    /// <summary>An adjective takes the gender, number and case of its noun.</summary>
    public sealed record Agreement() : GrammarRule("agree", "An adjective takes the gender, number and case of its noun");

    public sealed record Comparison(string Name, Degree Degree, string Reason) : GrammarRule(Name, Reason);
}
