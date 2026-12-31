using Gandrius.Application.Course;
using Gandrius.Domain.Course;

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
}
