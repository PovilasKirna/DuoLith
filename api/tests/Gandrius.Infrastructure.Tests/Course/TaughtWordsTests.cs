using Gandrius.Application.Course;
using Gandrius.Domain.Course;
using Gandrius.Domain.Grammar.Verbs;
using Gandrius.Infrastructure.Course.Import;
using Gandrius.Infrastructure.Grammar;
using Gandrius.Tests.Support;

namespace Gandrius.Infrastructure.Tests.Course;

/// <summary>Which words Practice may use once a word is taught, with the real dictionary and the course's own verbs.</summary>
public sealed class TaughtWordsTests(TaughtWordsTests.RealWords real) : IClassFixture<TaughtWordsTests.RealWords>
{
    [Theory]
    [InlineData("esu", "yra")]
    [InlineData("yra", "esame")]
    [InlineData("būti", "esi")]
    [InlineData("yra", "buvo")]
    [InlineData("esu", "bus")]
    [InlineData("nėra", "nesu")]
    [InlineData("nesu", "nebuvo")]
    [InlineData("eiti", "einu")]
    [InlineData("neina", "nėjo")]
    [InlineData("mokosi", "mokausi")]
    [InlineData("nesimoko", "nesimokė")]
    [InlineData("nesimoko", "nesimokau")]
    [InlineData("šuo", "šunį")]
    [InlineData("šuo", "šuns")]
    [InlineData("šunys", "šuo")]
    [InlineData("žmogus", "žmonės")]
    [InlineData("mėnuo", "mėnesį")]
    [InlineData("sesuo", "seserį")]
    [InlineData("duktė", "dukters")]
    public void KnowingOneFormIsKnowingTheOthers(string taught, string used) => Assert.Empty(ProblemsWith(taught, used));

    [Theory]
    [InlineData("yra", "nėra")]
    [InlineData("nėra", "yra")]
    [InlineData("eina", "neina")]
    [InlineData("mokosi", "nesimoko")]
    [InlineData("gerti", "geras")]
    [InlineData("eiti", "yra")]
    [InlineData("šuo", "katė")]
    public void AnotherWordHasToBeTaught(string taught, string used) =>
        Assert.Equal([$"p-used: not taught by lesson 1 of maistas: {used}"], ProblemsWith(taught, used));

    private IEnumerable<string> ProblemsWith(string taught, string used)
    {
        var draft = SmallCourse.Create(
            new Line("p-taught", "maistas", 8, new Phrase(taught, "", [], [])),
            new Line("p-used", "maistas", 9, new Phrase(used, "", [], [])));
        draft = draft with { Lexicon = draft.Lexicon with { Verbs = real.Verbs } };
        draft.Topics[0].ArrangeLessons([["p-taught"]]);
        draft.Topics[0].ArrangePractice([["p-used"]]);
        return new CourseChecker(real.Grammar).Check(draft).Problems.Select(problem => problem.ToString());
    }

    [Theory]
    [InlineData("Kava be {cukrus:ins}.", "Be cukraus!")]
    [InlineData("Kava be {me\u0307nuo:ins}.", "Be mėnesio!")]
    public void ADrillThatTheRulesCantFinishStillTeachesItsWords(string frame, string sentence)
    {
        var draft = SmallCourse.Create(new Line("p-cukrus", "maistas", 4, new Phrase(sentence, "Without it!", [], [])));
        draft.Topics[0].ArrangePractice([[], ["p-cukrus"]]);
        var drill = draft.Lines.Single(line => line.Id == "d-be-cukraus");
        drill.Rewrite(((FramedDrill)drill.Content) with { Frame = frame });

        var problem = Assert.Single(new CourseChecker(real.Grammar).Check(draft).Problems);

        Assert.Equal("d-be-cukraus: be takes the gen, the frame says ins", problem.ToString());
    }

    [Theory]
    [InlineData("gerti", "prs")]
    [InlineData("valgyti", "prs", "t-1: lesson 1 of maistas comes before the word valgyti, or before a drill of its form")]
    [InlineData("gerti", "pst", "t-1: lesson 1 of maistas comes before the word gerti, or before a drill of its form")]
    public void ATableAsksOnlyWhatWasTaught(string verb, string time, params string[] expected)
    {
        var draft = SmallCourse.Create(
            new Line("w-gerti", "maistas", 4, new Word("gerti", "to drink")),
            new Line("d-gerti", "maistas", 5, new FramedDrill("Mes {gerti:prs.1pl} kavą.", "We drink coffee.", "person", [])),
            new Line("t-1", "maistas", 6, new Table(verb, "to do", time)));
        draft = draft with { Lexicon = draft.Lexicon with { Verbs = real.Verbs } };
        draft.Topics[0].ArrangeLessons([["w-gerti", "t-1", "d-gerti"]]);

        Assert.Equal(expected, new CourseChecker(real.Grammar).Check(draft).Problems.Select(problem => problem.ToString()));
    }

    public sealed class RealWords
    {
        internal GrammarRulesAdapter Grammar { get; } = new(new LithuanianDictionary());

        public IReadOnlyList<PrincipalParts> Verbs { get; } = CourseFiles.Read(RealCourse.Root).Lexicon.Verbs;
    }
}
