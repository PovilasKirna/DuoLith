using Gandrius.Domain.Course;

namespace Gandrius.Domain.Tests.Course;

public sealed class WordTests
{
    [Fact]
    public void KnowsItsSyllablesAndTheLouderOne()
    {
        var syllables = Syllables.Read("šy-KREP-šis");

        Assert.Equal(["šy", "krep", "šis"], syllables!.Parts);
        Assert.Equal(1, syllables.Louder);
    }

    [Theory]
    [InlineData("šypsena", null)]
    [InlineData("šypsena", "ŠYP-se-na")]
    [InlineData("Ona", "o-NA")]
    [InlineData("šuo", "ŠUO")]
    [InlineData("katė", "ka-TE\u0307")]
    public void MayHaveSyllables(string text, string? syllables) =>
        Assert.Empty(new Word(text, "", syllables).FindProblems());

    [Theory]
    [InlineData("ka-va")]
    [InlineData("KA-VA")]
    [InlineData("Ka-va")]
    [InlineData("-KA-va")]
    public void NeedsExactlyOneLouderSyllable(string syllables) =>
        Assert.StartsWith("needs exactly one louder syllable", Assert.Single(new Word("kava", "coffee", syllables).FindProblems()), StringComparison.Ordinal);

    [Fact]
    public void FindsSyllablesOfAnotherWord() =>
        Assert.Equal(["its syllables make kavą"], new Word("kava", "coffee", "ka-VĄ").FindProblems());
}
