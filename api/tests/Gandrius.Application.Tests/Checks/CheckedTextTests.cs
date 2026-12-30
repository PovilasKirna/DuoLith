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
}
