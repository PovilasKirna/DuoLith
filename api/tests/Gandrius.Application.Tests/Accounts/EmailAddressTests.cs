using Gandrius.Application.Accounts;

namespace Gandrius.Application.Tests.Accounts;

public sealed class EmailAddressTests
{
    [Theory]
    [InlineData("ona@example.com", "ona@example.com")]
    [InlineData("  Ona.Onaite+test@Example.COM ", "ona.onaite+test@example.com")]
    [InlineData("info@ąžuolas.lt", "info@xn--uolas-2wa16f.lt")]
    public void IsTheSameHoweverItIsTyped(string typed, string expected)
    {
        Assert.True(EmailAddress.TryRead(typed, out var address));
        Assert.Equal(expected, address.Value);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("ona")]
    [InlineData("ona@")]
    [InlineData("ona@localhost")]
    [InlineData("ona@example..com")]
    [InlineData("ona@example.com, jonas@example.com")]
    [InlineData("Ona <ona@example.com>")]
    [InlineData("\"ona ona\"@example.com")]
    [InlineData("\"ona\"@example.com")]
    [InlineData("ona@example.com\r\nBcc: jonas@example.com")]
    [InlineData("jūratė@example.com")]
    [InlineData("ona@[127.0.0.1]")]
    public void RefusesWhatIsNotOneAddress(string? typed) => Assert.False(EmailAddress.TryRead(typed, out _));

    [Fact]
    public void HasLimits()
    {
        Assert.True(EmailAddress.TryRead($"{new string('a', 64)}@example.com", out _));
        Assert.False(EmailAddress.TryRead($"{new string('a', 65)}@example.com", out _));

        // 254 letters, and 255.
        var domain = string.Concat(Enumerable.Repeat("example.", 31)) + "com";
        Assert.True(EmailAddress.TryRead($"on@{domain}", out _));
        Assert.False(EmailAddress.TryRead($"ona@{domain}", out _));
    }
}
