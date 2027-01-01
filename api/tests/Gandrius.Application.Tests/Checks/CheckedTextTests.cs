using Gandrius.Application.Checks;

namespace Gandrius.Application.Tests.Checks;

public sealed class CheckedTextTests
{
    [Theory]
    [InlineData("Čia yra katė.", "Here is a dog.")]
    [InlineData("Čia yra šuo.", "Here is a cat.")]
    [InlineData("Čia yra katė.\nHere", "is a cat.")]
    public void AnyOtherTextHasAnotherHash(string lithuanian, string translation) =>
        Assert.NotEqual(CheckedText.HashOf("Čia yra katė.", "Here\nis a cat."), CheckedText.HashOf(lithuanian, translation));

    [Fact]
    public void OnlyALaterEditionHasAnotherHash()
    {
        var first = CheckedText.HashOf("katė", "cat");

        // Of a check that is stored already.
        Assert.Equal("b1f9c0918559a971df9a8da271a1ff44008b2a2f72f24775b9a7d841cb6db36c", first);
        Assert.Equal(first, CheckedText.HashOf("katė", "cat", edition: 0));
        Assert.Equal(3, new[] { first, CheckedText.HashOf("katė", "cat", 1), CheckedText.HashOf("katė", "cat", 2) }.Distinct().Count());
        Assert.NotEqual(CheckedText.HashOf("katė", "cat\n1"), CheckedText.HashOf("katė", "cat", edition: 1));
    }
}
