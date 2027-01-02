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

    [Theory]
    [InlineData("[Šunį] mato katė.", "w-kate", "w-suo")]
    [InlineData("[Šunį] mato katės.", "w-kate", "w-suo", "r-1: the one who does it has to be katė")]
    [InlineData("[Šunis] mato katė.", "w-kate", "w-suo", "r-1: the one that it's done to has to be šunį")]
    [InlineData("[Šunį] mato mama.", "w-kate", "w-suo", "r-1: the one who does it has to be katė")]
    [InlineData("[Katę] mato šuo.", "w-kate", "w-suo", "r-1: the one who does it has to be katė", "r-1: the one that it's done to has to be šunį")]
    [InlineData("[Šunį] mato katė.", "w-gone", "w-suo", "r-1: there is no word w-gone")]
    [InlineData("[Šunį] girdi katė.", "w-kate", "w-suo", "r-1: not taught by lesson 1 of maistas: girdi")]
    public void APairSaysWhatItsPicturesShow(string text, string who, string whom, params string[] expected) =>
        Assert.Equal(expected, ProblemsWithPair(new Pair(text, "The cat [sees] the dog.", who, whom), "Matau {katė:acc}.", "object"));

    [Fact]
    public void APairComesAfterADrillOfTheAccusative() =>
        Assert.Equal(
            ["r-1: lesson 1 of maistas comes before a drill of the accusative"],
            ProblemsWithPair(new Pair("[Šunį] mato katė.", "The cat [sees] the dog.", "w-kate", "w-suo"), "Matau be {katė:gen}.", "be"));

    private IEnumerable<string> ProblemsWithPair(Pair pair, string frame, string rule)
    {
        var draft = SmallCourse.Create(
            new Line("w-kate", "maistas", 4, new Word("katė", "cat")),
            new Line("w-suo", "maistas", 5, new Word("šuo", "dog")),
            new Line("d-kate", "maistas", 6, new FramedDrill(frame, "I see a cat.", rule, [])),
            new Line("r-1", "maistas", 7, pair));
        draft = draft with { Lexicon = draft.Lexicon with { Verbs = real.Verbs } };
        draft.Topics[0].ArrangeLessons([["w-kate", "w-suo", "d-kate", "r-1"]]);
        return new CourseChecker(real.Grammar).Check(draft).Problems.Select(problem => problem.ToString());
    }

    [Theory]
    [InlineData("Labas.", "rima")]
    [InlineData("Katė.", "rima", "s-1: not taught by lesson 1 of maistas: katė")]
    [InlineData("Arbatta.", "rima", "s-1: not in the dictionary: Arbatta", "s-1: not taught by lesson 1 of maistas: arbatta")]
    [InlineData("Labas.", "will", "s-1: Ona has the voice will, but talks have only rima and zilvinas")]
    public void ATalkUsesWordsThatWereTaughtAlsoInItsWrongReplies(string wrongReply, string voice, params string[] expected)
    {
        var talk = Talks.AtTheCafe;
        var draft = SmallCourse.Create(
            new Line("p-taught", "maistas", 4, new Phrase(string.Join(' ', talk.Lithuanian.Append("Labas.")), "", [], [])),
            new Line("s-1", "maistas", 5, talk with
            {
                People = [talk.People[0], talk.People[1] with { Voice = voice }],
                Questions = [talk.Questions[0], new ReplyQuestion(3, [wrongReply, "Ko norėtumėte?"])],
            }));
        draft = draft with { Lexicon = draft.Lexicon with { Verbs = real.Verbs } };
        draft.Topics[0].ArrangeLessons([["p-taught"]]);
        draft.Topics[0].ArrangePractice([["s-1"]]);

        Assert.Equal(expected, new CourseChecker(real.Grammar).Check(draft).Problems.Select(problem => problem.ToString()));
    }

    public sealed class RealWords
    {
        internal GrammarRulesAdapter Grammar { get; } = new(new LithuanianDictionary());

        public IReadOnlyList<PrincipalParts> Verbs { get; } = CourseFiles.Read(RealCourse.Root).Lexicon.Verbs;
    }
}
