using Gandrius.Domain.Course;

namespace Gandrius.Domain.Tests.Course;

public sealed class DrillSyllablesTests
{
    [Theory]
    [InlineData("Negeriu kav[os].", "ka-VOS")]
    [InlineData("[Ka]va skani.", "ka-VA")]
    [InlineData("Matau kate\u0328[s].", "ka-TĘS")]
    public void AreThoseOfTheWordWithTheAnswer(string text, string syllables) => Assert.Empty(Drill(text, syllables).FindProblems());

    [Fact]
    public void FindsThoseOfAnotherWord() =>
        Assert.Equal(["its syllables make negeriu"], Drill("Negeriu kav[os].", "NE-ge-riu").FindProblems());

    [Fact]
    public void AreOfOneWordOnly()
    {
        Assert.Equal(
            ["has syllables, so its gap can't be longer than one word"],
            Drill("Geriu [šaltą kavą].", "ŠAL-tą ka-vą").FindProblems());
        Assert.Empty(Drill("Geriu [šaltą kavą].", null).FindProblems());
    }

    private static WrittenDrill Drill(string text, string? syllables) =>
        new(text, "", [new("os", null), new("Ka", null), new("s", null), new("šaltą kavą", null)], "", syllables);
}
