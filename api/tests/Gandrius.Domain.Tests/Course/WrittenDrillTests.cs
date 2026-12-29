using Gandrius.Domain.Course;

namespace Gandrius.Domain.Tests.Course;

public sealed class WrittenDrillTests
{
    [Fact]
    public void AcceptsADrillWithItsAnswerAmongTheOptions() =>
        Assert.Empty(Drill("Kava be cukr[aus].", "us", "aus", "ų").FindProblems());

    [Fact]
    public void FindsAMissingAnswer() =>
        Assert.Equal(["answer missing from options"], Drill("Kava be cukr[aus].", "us", "ų").FindProblems());

    [Fact]
    public void FindsARepeatedOption() =>
        Assert.Equal(["repeated option"], Drill("Kava be cukr[aus].", "aus", "us", "us").FindProblems());

    [Theory]
    [InlineData("Kava be cukraus.")]
    [InlineData("Kava be cukr[].")]
    [InlineData("Kav[a] be cukr[aus].")]
    [InlineData("Kava be cukr[aus.")]
    public void NeedsExactlyOneGap(string text) =>
        Assert.Equal(["needs exactly one answer in square brackets"], Drill(text, "aus", "us").FindProblems());

    [Fact]
    public void ReadsWithoutTheBrackets() =>
        Assert.Equal(["Kava be cukraus."], Drill("Kava be cukr[aus].", "aus", "us").Lithuanian);

    private static WrittenDrill Drill(string text, params string[] options) =>
        new(text, "Coffee without sugar.", [.. options.Select(option => new DrillOption(option, null))], "A tip.");
}
