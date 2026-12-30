using Gandrius.Application.Accounts;

namespace Gandrius.Application.Tests.Accounts;

public sealed class BrowserSecretTests
{
    [Fact]
    public void IsTheSameAfterTheCookie()
    {
        var secret = BrowserSecret.Create();

        Assert.True(BrowserSecret.TryRead(secret.ToText(), out var read));
        Assert.Equal(secret.Hash, read.Hash);
        Assert.Equal(secret.HashCode("123456"), read.HashCode("123456"));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("password")]
    [InlineData("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA")]
    [InlineData("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA")]
    [InlineData("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+A")]
    public void RefusesWhatIsNot32BytesInBase64Url(string? text) => Assert.False(BrowserSecret.TryRead(text, out _));
}
