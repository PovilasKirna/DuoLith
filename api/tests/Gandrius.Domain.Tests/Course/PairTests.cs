using Gandrius.Domain.Course;

namespace Gandrius.Domain.Tests.Course;

public sealed class PairTests
{
    private static readonly Pair Pair = new("[Šunį] mato katė.", "The cat [sees] the dog.", "w-kate", "w-suo");

    [Fact]
    public void TheWrongAnswerIsTheOtherWayRound()
    {
        Assert.Empty(Pair.FindProblems());

        var finished = Pair.Finish();

        Assert.Equal("Šunį mato katė.", finished.Text);
        Assert.Equal("The cat sees the dog.", finished.Translation);
        Assert.Equal("The dog sees the cat.", finished.Swapped);
        Assert.Equal("Who sees whom?", finished.Question);
        Assert.StartsWith("The accusative, šunį, says whom.", finished.Tip, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("Mum [is waiting for] dad.", "Dad is waiting for mum.", "Who is waiting for whom?")]
    [InlineData("The cat [sees] the dog", "The dog sees the cat", "Who sees whom?")]
    public void AVerbCanBeAFewWords(string translation, string swapped, string question)
    {
        var finished = (Pair with { Translation = translation }).Finish();

        Assert.Equal((swapped, question), (finished.Swapped, finished.Question));
    }

    [Theory]
    [InlineData("Šunį mato katė.", "The cat [sees] the dog.", "w-suo")]
    [InlineData("[Šunį] mato [katė].", "The cat [sees] the dog.", "w-suo")]
    [InlineData("[Šunį] mato katė.", "The cat sees the dog.", "w-suo")]
    [InlineData("[Šunį] mato katė.", "The cat [sees].", "w-suo")]
    [InlineData("[Šunį] mato katė.", "[See] the dog.", "w-suo")]
    [InlineData("[Šunį] mato katė.", "The cat [sees] the dog.", "w-kate")]
    public void EachMistakeIsAProblem(string text, string translation, string whom) =>
        Assert.Single((Pair with { Text = text, Translation = translation, Whom = whom }).FindProblems());
}
