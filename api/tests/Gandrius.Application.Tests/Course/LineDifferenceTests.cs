using Gandrius.Application.Course;
using Gandrius.Domain.Course;
using Gandrius.Tests.Support;
using DrillForm = Gandrius.Domain.Grammar.Drills.DrillForm;

namespace Gandrius.Application.Tests.Course;

public sealed class LineDifferenceTests
{
    [Fact]
    public void TheNameOfAChoiceCounts()
    {
        var before = Drill(new("as", "nominative"), new("o", null));
        var after = Drill(new("as", "accusative"), new("o", null));

        Assert.Equal(
            [new FieldChange(LineField.Options, "as (nominative), o", "as (accusative), o")],
            LineDifference.Between(before, after));
    }

    [Fact]
    public void SyllablesCount() =>
        Assert.Equal(
            [new FieldChange(LineField.Syllables, null, "ka-VA")],
            LineDifference.Between(new Word("kava", "coffee"), new Word("kava", "coffee", "ka-VA")));

    [Fact]
    public void TheSyllablesOfADrillCountToo()
    {
        var framed = new FramedDrill("Be {kava:gen}.", "Without coffee.", "be", []);

        FieldChange[] expected = [new(LineField.Syllables, null, "ka-VOS")];
        Assert.Equal(expected, LineDifference.Between(framed, framed with { Syllables = "ka-VOS" }));
        Assert.Equal(expected, LineDifference.Between(Drill(), Drill() with { Syllables = "ka-VOS" }));
    }

    private static WrittenDrill Drill(params DrillOption[] options) => new("Nam[o].", "Of the house.", options, "Genitive.");

    [Fact]
    public void NamesTheTimeOfATable() =>
        Assert.Equal(
            [new FieldChange(LineField.Form, "prs", "pst")],
            LineDifference.Between(new Table("gerti", "to drink", "prs"), new Table("gerti", "to drink", "pst")));

    [Fact]
    public void NamesTheFormsOfAFinishedTable()
    {
        var now = new FilledTable("gerti", "to drink", DrillForm.Present, ["geriu", "geri"], ["gerk", "gėrė"]);
        var past = now with { Form = DrillForm.Past, Forms = ["gėriau", "gėrei"], Decoys = ["gerk", "geria"] };

        Assert.Equal(
            [new FieldChange(LineField.Decoys, "gerk, gėrė", "gerk, geria"), new FieldChange(LineField.Forms, "geriu, geri", "gėriau, gėrei")],
            LineDifference.Between(now, past));
    }

    [Fact]
    public void NamesEachPartOfATalk()
    {
        var talk = Talks.AtTheCafe;
        var (ona, reply) = (talk.Turns[1], (ReplyQuestion)talk.Questions[1]);

        Assert.Equal(
            [new FieldChange(LineField.People, "The waiter (zilvinas), Ona (rima)", "The waiter (rima), Ona (zilvinas)")],
            LineDifference.Between(talk, talk with { People = [new("The waiter", "rima"), new("Ona", "zilvinas")] }));
        Assert.Equal(
            [
                new FieldChange(LineField.Turns, "The waiter: What would you like? / Ona: I’d like some tea.", "The waiter: What would you like? / Ona: Tea."),
            ],
            LineDifference.Between(
                talk with { Turns = [.. talk.Turns.Take(2)] },
                talk with { Turns = [talk.Turns[0], ona with { Translation = "Tea." }] }));
        Assert.Equal(
            [new FieldChange(LineField.Questions, "The reply to line 3 (not Štai jūsų sąskaita., Ko norėtumėte?)", "The reply to line 1 (not Ne.)")],
            LineDifference.Between(
                talk with { Questions = [reply] }, talk with { Questions = [new ReplyQuestion(1, ["Ne."])] }));
    }

    [Fact]
    public void ShowsASentenceThatMovesToTheNextLineOfATalk()
    {
        var talk = Talks.AtTheCafe;
        var (first, second) = (talk.Turns[0], talk.Turns[1]);

        Assert.Equal(
            [new FieldChange(LineField.Lithuanian, "Labas. Ačiū. / Viso gero.", "Labas. / Ačiū. Viso gero.")],
            LineDifference.Between(
                talk with { Turns = [first with { Text = "Labas. Ačiū." }, second with { Text = "Viso gero." }] },
                talk with { Turns = [first with { Text = "Labas." }, second with { Text = "Ačiū. Viso gero." }] }));
    }

    [Fact]
    public void NamesWhatANumberShows()
    {
        var number = new Number("Pusė keturių.", "Half past three.", "4:30");

        Assert.Equal([new FieldChange(LineField.Shows, "4:30", "3:30")], LineDifference.Between(number, number with { Shows = "3:30" }));
        Assert.Equal(
            [
                new FieldChange(LineField.Decoys, "5:30, 5:00, 4:00", "4:30, 4:00, 3:00"),
                new FieldChange(LineField.Tip, "It says that half of the fifth hour has gone.", "It says that half of the fourth hour has gone."),
                new FieldChange(LineField.Shows, "4:30", "3:30"),
            ],
            LineDifference.Between(number.Finish(), (number with { Shows = "3:30" }).Finish()));
    }

    [Fact]
    public void NamesThePicturesOfAPair()
    {
        var pair = new Pair("[Šunį] mato katė.", "The cat [sees] the dog.", "w-kate", "w-suo");

        Assert.Equal([new FieldChange(LineField.Whom, "w-suo", "w-arklys")], LineDifference.Between(pair, pair with { Whom = "w-arklys" }));
        Assert.Equal(
            [
                new FieldChange(LineField.English, "The cat sees the dog.", "The cat hears the dog."),
                new FieldChange(LineField.Swapped, "The dog sees the cat.", "The dog hears the cat."),
            ],
            LineDifference.Between(pair.Finish(), (pair with { Translation = "The cat [hears] the dog." }).Finish()));
    }
}
