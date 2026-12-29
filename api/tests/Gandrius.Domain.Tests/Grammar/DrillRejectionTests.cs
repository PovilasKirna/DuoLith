using Gandrius.Domain.Grammar;
using Gandrius.Domain.Grammar.Drills;
using Gandrius.Domain.Grammar.Verbs;

namespace Gandrius.Domain.Tests.Grammar;

public class DrillRejectionTests
{
    private readonly DrillBuilder _builder = new(TestData.Lexicon);

    [Theory]
    [InlineData("Šuo yra prie lovos.")]
    [InlineData("Šuo yra prie {lova}.")]
    [InlineData("Šuo yra prie {:gen}.")]
    public void FrameWithoutAProperGap(string frame) => AssertRejected(frame, "prie", new GrammarError.BadFrame(), "bad frame");

    [Theory]
    [InlineData("Šuo yra prie {lova:geni}.", "geni")]
    [InlineData("Šuo yra prie {lova:gen.dual}.", "gen.dual")]
    [InlineData("Aš {eiti:prs} namo.", "prs")]
    [InlineData("Aš {eiti:prs.4sg} namo.", "prs.4sg")]
    [InlineData("Aš {eiti:prs.1sg.pl} namo.", "prs.1sg.pl")]
    public void UnknownForm(string frame, string form) =>
        AssertRejected(frame, "prie", new GrammarError.UnknownForm(form), $"unknown form “{form}”");

    [Fact]
    public void UnknownRule() =>
        AssertRejected("Šuo yra prie {lova:gen}.", "šalia", new GrammarError.UnknownRule("šalia"), "unknown rule šalia");

    [Fact]
    public void WrongCaseForTheRule() => AssertRejected(
        "Šuo yra prie {lova:acc}.",
        "prie",
        new GrammarError.WrongCase("prie", GrammaticalCase.Genitive, GrammaticalCase.Accusative),
        "prie takes the gen, the frame says acc");

    [Fact]
    public void RuleAboutVerbsOnANoun() =>
        AssertRejected("Aš {lova:gen}.", "person", new GrammarError.RuleDoesNotFit("person", "gen"), "person doesn't fit gen");

    [Theory]
    [InlineData("Šuo yra po {lova:gen}.")]
    [InlineData("Prie lovos yra {šuo:gen}.")]
    [InlineData("{lova:gen}")]
    public void MissingPreposition(string frame) =>
        AssertRejected(frame, "prie", new GrammarError.WordNotBeforeGap("prie"), "“prie” should stand just before the gap");

    [Theory]
    [InlineData("Perku {katė:acc}.", "turėti")]
    [InlineData("Turiu {katė:gen}.", "neturėti")]
    [InlineData("Neturiu {katė:acc}.", "turėti")]
    public void VerbMissingFromTheSentence(string frame, string rule) =>
        AssertRejected(frame, rule, new GrammarError.VerbNotInSentence(rule), $"no form of {rule} in the sentence");

    [Fact]
    public void RuleForAVerbThatTheLexiconLacks()
    {
        var builder = new DrillBuilder(new Lexicon([], []));

        Assert.Equal(new GrammarError.VerbNotInLexicon("turėti"), builder.Build(new("id", "Turiu {katė:acc}.", "turėti", [])).Error);
    }

    [Theory]
    [InlineData("Aš {bliauti:prs.1sg}.", "person")]
    [InlineData("Noriu {bliauti:inf}.", "infinitive")]
    public void UnknownVerb(string frame, string rule) =>
        AssertRejected(frame, rule, new GrammarError.VerbNotInLexicon("bliauti"), "verb not in lexicon: bliauti");

    [Fact]
    public void VerbWithImpossiblePrincipalParts()
    {
        var builder = new DrillBuilder(new Lexicon([new PrincipalParts("eiti", "einu", "ėjo")], []));

        GrammarError? error = builder.Build(new("id", "Aš {eiti:prs.1sg} namo.", "person", [])).Error;

        Assert.Equal(new GrammarError.NoConjugation("eiti"), error);
        Assert.Equal("No conjugation rule for “eiti”", error?.Message);
    }

    [Fact]
    public void NounWithAnUnknownEnding() =>
        AssertRejected("Turiu {taksi:acc}.", "turėti", new GrammarError.NoDeclension("taksi"), "No declension rule for “taksi”");

    [Fact]
    public void AdjectiveWithAnUnknownEnding() => AssertRejected(
        "{rožinė@katė:nom} katė", "agree", new GrammarError.NoAdjectiveRule("rožinė"), "No rule for adjective “rožinė”");

    [Theory]
    [InlineData("Šuo yra prie {durys:gen}.", "prie", "durys")]
    [InlineData("{didelis@durys:nom} durys", "agree", "durys")]
    [InlineData("Durys {didelis@durys:more} už langą.", "than", "durys")]
    public void SingularOfANounThatHasNone(string frame, string rule, string noun) =>
        AssertRejected(frame, rule, new GrammarError.MissingNumber(noun, GrammaticalNumber.Singular), $"{noun} has no sg");

    [Theory]
    [InlineData("Du {katė:nom}.", "many")]
    [InlineData("Daug {katė:gen}.", "lots")]
    public void NumberWithASingularNoun(string frame, string rule) =>
        AssertRejected(frame, rule, new GrammarError.NeedsPlural(), "needs a plural");

    [Theory]
    [InlineData("Dešimt {katė:nom.pl}.", "many", "from two to nine")]
    [InlineData("Čia {katė:nom.pl}.", "many", "from two to nine")]
    [InlineData("Dvidešimt viena {katė:gen.pl}.", "lots", "such as dešimt or daug")]
    [InlineData("Trisdešimt viena {katė:nom.pl}.", "many", "from two to nine")]
    [InlineData("Dvidešimt dvi {katė:gen.pl}.", "lots", "such as dešimt or daug")]
    [InlineData("{katė:gen.pl} yra daug.", "lots", "such as dešimt or daug")]
    public void NumberThatTakesAnotherCase(string frame, string rule, string kind) => AssertRejected(
        frame, rule, new GrammarError.NoNumberBeforeGap(kind), $"needs a number {kind} before the gap, in words");

    [Theory]
    [InlineData("{geras@katė:nom} katės", "katė")]
    [InlineData("{geras@draugas:nom} draugė", "draugas")]
    [InlineData("Matau {geras@draugas:acc} draugas.", "draugą")]
    [InlineData("{geras@draugas:nom.pl} draugas", "draugai")]
    public void AdjectiveBeforeANounThatDoesNotMatch(string frame, string expected) =>
        AssertRejected(frame, "agree", new GrammarError.NounNotAfterGap(expected), $"expected “{expected}” after the gap");

    [Fact]
    public void AdjectiveWithARuleForNouns() => AssertRejected(
        "prie {geras@draugas:gen} draugo", "prie", new GrammarError.RuleDoesNotFit("prie", "an adjective"), "prie doesn't fit an adjective");

    [Theory]
    [InlineData("Brolis {aukštas@brolis:more} už mane.", "most")]
    [InlineData("Brolis {aukštas@brolis:most} šeimoje.", "than")]
    [InlineData("Brolis {aukštas@brolis:more} už mane.", "agree")]
    public void ComparisonWithTheWrongRule(string frame, string rule) =>
        AssertRejected(frame, rule, new GrammarError.WrongComparisonRule(), "rule should be than or most");

    [Fact]
    public void ComparisonWithNothing() =>
        AssertRejected("Brolis {aukštas@brolis:more}.", "than", new GrammarError.NothingToCompareWith(), "nothing to compare with");

    [Fact]
    public void ComparisonWhoseNounIsOnlyInTheGap() => AssertRejected(
        "Sesė {aukštas@brolis:more} už mane.", "than", new GrammarError.NounNotInSentence("brolis"), "brolis is not in the sentence");

    [Fact]
    public void ComparisonWithoutANoun() => AssertRejected(
        "Brolis {aukštas:more} už mane.",
        "than",
        new GrammarError.ComparisonWithoutNoun("aukštas"),
        "aukštas needs a noun to agree with, as in {aukštas@brolis:more}");

    [Theory]
    [InlineData("Mes {eiti:prs.1sg} namo.", "aš")]
    [InlineData("{eiti:prs.2pl} namo.", "jūs")]
    public void WrongSubject(string frame, string subject) =>
        AssertRejected(frame, "person", new GrammarError.WrongSubject(subject), $"subject should be {subject}");

    [Theory]
    [InlineData("Aš {eiti:prs.3} namo.", "person", "jis, ji and jie")]
    [InlineData("Vakar mes {eiti:pst.1sg} namo.", "vakar", "aš")]
    [InlineData("Vakar {eiti:pst.1sg} mes namo.", "vakar", "aš")]
    [InlineData("Vaikystėje jis {eiti:frq.1pl} pėsčiomis.", "used", "mes")]
    [InlineData("Tu {eiti:cnd.1sg} namo.", "would", "aš")]
    [InlineData("Vakar mama ir aš {eiti:pst.2sg} namo.", "vakar", "tu")]
    [InlineData("Vakar mama ir aš {eiti:pst.1sg} namo.", "vakar", "aš")]
    [InlineData("Vakar aš ir mama {eiti:pst.2pl} namo.", "vakar", "jūs")]
    [InlineData("Vakar tu ir jis {eiti:pst.3} namo.", "vakar", "jis, ji and jie")]
    [InlineData("Mama sako, kad aš {eiti:prs.3} namo.", "person", "jis, ji and jie")]
    public void SubjectThatDoesNotGoWithTheVerb(string frame, string rule, string subject) =>
        AssertRejected(frame, rule, new GrammarError.WrongSubject(subject), $"subject should be {subject}");

    [Theory]
    [InlineData("command", Tense.Imperative, "command needs imp")]
    [InlineData("used", Tense.PastFrequentative, "used needs frq")]
    [InlineData("would", Tense.Conditional, "would needs cnd")]
    public void WrongTenseForTheRule(string rule, Tense required, string message) =>
        AssertRejected("Tu {eiti:prs.2sg} namo.", rule, new GrammarError.WrongTense(rule, required), message);

    [Fact]
    public void CommandToNobody() =>
        AssertRejected("{eiti:imp.3} namo!", "command", new GrammarError.CommandToNobody(), "command needs 2sg or 2pl");

    [Theory]
    [InlineData("rytoj")]
    [InlineData("prie")]
    public void TenseThatTheRuleDoesNotAskFor(string rule) =>
        AssertRejected("Vakar aš {eiti:pst.1sg} namo.", rule, new GrammarError.RuleDoesNotFit(rule, "pst"), $"{rule} doesn't fit pst");

    [Theory]
    [InlineData("Aš {eiti:pst.1sg} namo.")]
    [InlineData("Vakare aš {eiti:pst.1sg} namo.")]
    public void MissingTimeWord(string frame) =>
        AssertRejected(frame, "vakar", new GrammarError.TimeWordMissing("vakar"), "no vakar in sentence");

    [Theory]
    [InlineData("Mama {eiti:inf} namo.", "infinitive")]
    [InlineData("Noriu {eiti:inf} namo.", "person")]
    public void InfinitiveWithoutAHelperVerb(string frame, string rule) =>
        AssertRejected(frame, rule, new GrammarError.NoHelperVerb(), "needs a helper verb before the gap");

    [Fact]
    public void TooFewFormsLeftToChooseFrom()
    {
        var template = new DrillTemplate("id", "Turiu {katė:acc}.", "turėti", [GrammaticalCase.Nominative, GrammaticalCase.Genitive]);

        GrammarError? error = _builder.Build(template).Error;

        Assert.Equal(new GrammarError.TooFewForms(), error);
        Assert.Equal("not enough different forms", error?.Message);
    }

    private void AssertRejected(string frame, string rule, GrammarError expected, string message)
    {
        GrammarError? error = _builder.Build(new DrillTemplate("id", frame, rule, [])).Error;

        Assert.Equal(expected, error);
        Assert.Equal(message, error?.Message);
    }
}
