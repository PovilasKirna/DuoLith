using Gandrius.Application.Course;
using Gandrius.Domain.Course;
using Gandrius.Tests.Support;

namespace Gandrius.Application.Tests.Course;

public sealed class CompareDraftTests
{
    [Fact]
    public async Task LinesComeInTheOrderOfThePath()
    {
        var draft = SmallCourse.Create(
            new Line("p-first", "maistas", 4, new Phrase("Kava.", "Coffee.", [], [])),
            new Line("w-spare", "maistas", 5, new Word("kava", "coffee")));
        draft.Topics[0].ArrangePractice([["p-first"], []]);

        var compared = await new CompareDraft(
            new InMemoryDraftStore(draft), new InMemoryReleaseStore(), new CourseChecker(new FakeGrammar()))
            .ExecuteAsync(CancellationToken.None);

        Assert.Equal(
            ["w-kava", "p-skanu", "p-first", "d-kava", "d-be-cukraus", "w-spare"],
            compared.Lines.Select(line => line.Written.Id));
        Assert.All(compared.Lines, line => Assert.Equal(LineChange.New, line.Change));
    }

    [Fact]
    public void AnythingThatSomeoneReadsInATalkNeedsANewCheck()
    {
        var talk = Talks.AtTheCafe;
        var (first, others) = (talk.Turns[0], talk.Turns.Skip(1));
        Talk[] changed =
        [
            talk with { Translation = "In a café" },
            talk with { Turns = [first with { Translation = "What do you want?" }, .. others] },
            talk with { Turns = [first with { Who = "Ona" }, .. others] },
            talk with { Questions = [talk.Questions[0]] },
            talk with { Questions = [talk.Questions[0], new ReplyQuestion(1, talk.Questions[1].Wrong)] },
        ];
        var otherVoice = talk with { People = [.. talk.People.Select(person => person with { Voice = "rima" })] };

        Assert.DoesNotContain(HashOf(talk), changed.Select(HashOf));
        Assert.Equal(HashOf(talk), HashOf(otherVoice));
        Assert.Equal("Ko norėtumėte? Norėčiau arbatos. Su pienu ar be pieno? Be pieno, prašau.", Compared(talk).Text);

        static string HashOf(Talk talk) => Compared(talk).TextHash;

        static ComparedLine Compared(Talk talk) =>
            new(new Line("s-cafe", "maistas", 0, talk), Finished: null, Live: null, LiveWritten: null, Problems: []);
    }
}
