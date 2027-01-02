using Gandrius.Domain.Course;
using Gandrius.Tests.Support;

namespace Gandrius.Domain.Tests.Course;

public sealed class TalkTests
{
    private static readonly Talk Talk = Talks.AtTheCafe;

    [Fact]
    public void SaysItsLinesAndAlsoItsWrongReplies() =>
        Assert.Equal(
            ["Ko norėtumėte?", "Norėčiau arbatos.", "Su pienu ar be pieno?", "Be pieno, prašau.", "Štai jūsų sąskaita.", "Ko norėtumėte?"],
            Talk.Lithuanian);

    [Fact]
    public void AReplyIsAskedForByNameAndTheRightOneIsTheNextLine()
    {
        TalkQuestion[] questions = [.. Talk.Questions, new ReplyQuestion(2, [])];

        Assert.Equal(
            [
                ("What does Ona want?", "Tea without milk"),
                ("What does Ona say?", "Be pieno, prašau."),
                ("What does the waiter say?", "Su pienu ar be pieno?"),
            ],
            questions.Select(question => (Talk.TextOf(question), Talk.AnswerTo(question))));
    }

    [Fact]
    public void ASentenceThatMovesToTheNextLineAsksForANewCheck()
    {
        var (first, second) = (Talk.Turns[0], Talk.Turns[1]);
        var before = Talk with { Turns = [first with { Text = "Labas. Ačiū." }, second with { Text = "Viso gero." }] };
        var after = Talk with { Turns = [first with { Text = "Labas." }, second with { Text = "Ačiū. Viso gero." }] };

        Assert.Equal(before.ToWrittenText(), after.ToWrittenText());
        Assert.NotEqual(before.ToCheckedTranslation(), after.ToCheckedTranslation());
    }

    [Fact]
    public void ALineBreakCannotHideWhereAnAnswerEnds()
    {
        var before = Talk with { Questions = [new MeaningQuestion("What is it?", "Apples\nand pears", ["Milk", "Bread"])] };
        var after = Talk with { Questions = [new MeaningQuestion("What is it?", "Apples", ["and pears\nMilk", "Bread"])] };

        Assert.NotEqual(before.ToCheckedTranslation(), after.ToCheckedTranslation());
    }

    public static TheoryData<Talk, string[]> Refused => new()
    {
        { Talk, [] },
        { Talk with { Turns = [.. Talk.Turns, Talk.Turns[0]] }, ["has 5 lines, and a talk needs two to four"] },
        {
            Talk with { Turns = [Talk.Turns[0]], Questions = [Asked(1), Asked(2)] },
            [
                "has 1 lines, and a talk needs two to four",
                "has no line of Ona",
                "needs a question that asks for the reply",
            ]
        },
        { Talk with { People = [.. Talk.People, new TalkPerson("Jonas", "will")] }, ["needs exactly two people with different names", "has no line of Jonas"] },
        { Talk with { People = [Talk.People[1], Talk.People[1]] }, ["needs exactly two people with different names", "has a line of The waiter, who isn't one of its people"] },
        { Talk with { Questions = [Talk.Questions[1]] }, ["has 1 questions, and a talk needs two or three"] },
        { Talk with { Questions = [Asked(1), Asked(2), Asked(3), Talk.Questions[1]] }, ["has 4 questions, and a talk needs two or three"] },
        { Talk with { Questions = [Asked(1), new ReplyQuestion(3, ["Ačiū."])] }, ["question 2 needs exactly two wrong answers"] },
        { Talk with { Questions = [Asked(1), new ReplyQuestion(0, ["Ačiū.", "Labas."])] }, [NoReplyTo(0)] },
        { Talk with { Questions = [Asked(1), new ReplyQuestion(4, ["Ačiū.", "Labas."])] }, [NoReplyTo(4)] },
        { Talk with { Turns = [Talk.Turns[0], Talk.Turns[1], Talk.Turns[3]], Questions = [Asked(1), new ReplyQuestion(2, ["Ačiū.", "Labas."])] }, [NoReplyTo(2)] },
        { Talk with { Questions = [Asked(1), new ReplyQuestion(3, ["be pieno, prašau.", "Labas."])] }, ["has the answer \"Be pieno, prašau.\" more than once"] },
        { Talk with { Questions = [Asked(1), Asked(1), Talk.Questions[1]] }, ["has the answer \"1\" more than once", "has the answer \"1a\" more than once", "has the answer \"1b\" more than once"] },
    };

    [Theory]
    [MemberData(nameof(Refused))]
    public void NeedsTwoPeopleAndQuestionsThatCanBeAnswered(Talk talk, string[] expected) =>
        Assert.Equal(expected, talk.FindProblems());

    private static MeaningQuestion Asked(int number) => new("What?", $"{number}", [$"{number}a", $"{number}b"]);

    private static string NoReplyTo(int line) =>
        $"question 2 asks for the reply to line {line}, but the other person says nothing after it";
}
