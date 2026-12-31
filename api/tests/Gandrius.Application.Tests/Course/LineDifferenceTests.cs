using Gandrius.Application.Course;
using Gandrius.Domain.Course;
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
