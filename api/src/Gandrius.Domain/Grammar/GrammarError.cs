namespace Gandrius.Domain.Grammar;

/// <summary>Why a word can't be inflected, or why a drill breaks the rule it's meant to teach.</summary>
public abstract record GrammarError
{
    private GrammarError()
    {
    }

    /// <summary>An explanation for the person who wrote the line.</summary>
    public abstract string Message { get; }

    // Words

    public sealed record NoDeclension(string Noun) : GrammarError
    {
        public override string Message => $"No declension rule for “{Noun}”";
    }

    public sealed record NoAdjectiveRule(string Adjective) : GrammarError
    {
        public override string Message => $"No rule for adjective “{Adjective}”";
    }

    public sealed record NoConjugation(string Verb) : GrammarError
    {
        public override string Message => $"No conjugation rule for “{Verb}”";
    }

    public sealed record VerbNotInLexicon(string Verb) : GrammarError
    {
        public override string Message => $"verb not in lexicon: {Verb}";
    }

    public sealed record MissingNumber(string Noun, GrammaticalNumber Number) : GrammarError
    {
        public override string Message => $"{Noun} has no {Number.Code()}";
    }

    // How the frame is written

    public sealed record BadFrame : GrammarError
    {
        public override string Message => "bad frame";
    }

    public sealed record UnknownForm(string Form) : GrammarError
    {
        public override string Message => $"unknown form “{Form}”";
    }

    public sealed record ComparisonWithoutNoun(string Adjective) : GrammarError
    {
        public override string Message => $"{Adjective} needs a noun to agree with, as in {{{Adjective}@brolis:more}}";
    }

    // Whether the rule fits the gap

    public sealed record UnknownRule(string Rule) : GrammarError
    {
        public override string Message => $"unknown rule {Rule}";
    }

    public sealed record RuleDoesNotFit(string Rule, string Form) : GrammarError
    {
        public override string Message => $"{Rule} doesn't fit {Form}";
    }

    public sealed record WrongCase(string Rule, GrammaticalCase Required, GrammaticalCase Actual) : GrammarError
    {
        public override string Message => $"{Rule} takes the {Required.Code()}, the frame says {Actual.Code()}";
    }

    public sealed record WrongTense(string Rule, Tense Required) : GrammarError
    {
        public override string Message => $"{Rule} needs {Required.Code()}";
    }

    public sealed record TableOfCommands : GrammarError
    {
        public override string Message => "a table needs a form for each person, and nobody commands themselves";
    }

    public sealed record CommandToNobody : GrammarError
    {
        public override string Message => "command needs 2sg or 2pl";
    }

    public sealed record WrongComparisonRule : GrammarError
    {
        public override string Message => "rule should be than or most";
    }

    public sealed record NeedsPlural : GrammarError
    {
        public override string Message => "needs a plural";
    }

    // Whether the sentence gives a reason for the form

    public sealed record NoHelperVerb : GrammarError
    {
        public override string Message => "needs a helper verb before the gap";
    }

    public sealed record NothingToCompareWith : GrammarError
    {
        public override string Message => "nothing to compare with";
    }

    public sealed record NounNotInSentence(string Noun) : GrammarError
    {
        public override string Message => $"{Noun} is not in the sentence";
    }

    public sealed record NoNumberBeforeGap(string Kind) : GrammarError
    {
        public override string Message => $"needs a number {Kind} before the gap, in words";
    }

    public sealed record NounNotAfterGap(string Expected) : GrammarError
    {
        public override string Message => $"expected “{Expected}” after the gap";
    }

    public sealed record WrongSubject(string Expected) : GrammarError
    {
        public override string Message => $"subject should be {Expected}";
    }

    public sealed record TimeWordMissing(string TimeWord) : GrammarError
    {
        public override string Message => $"no {TimeWord} in sentence";
    }

    public sealed record WordNotBeforeGap(string Word) : GrammarError
    {
        public override string Message => $"“{Word}” should stand just before the gap";
    }

    public sealed record VerbNotInSentence(string Rule) : GrammarError
    {
        public override string Message => $"no form of {Rule} in the sentence";
    }

    // Whether the drill offers a real choice

    public sealed record TooFewForms : GrammarError
    {
        public override string Message => "not enough different forms";
    }
}
