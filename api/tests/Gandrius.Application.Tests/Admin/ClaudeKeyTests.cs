using Gandrius.Application.Admin;

namespace Gandrius.Application.Tests.Admin;

public sealed class ClaudeKeyTests
{
    [Fact]
    public void AKeyIsReadBackFromItsText()
    {
        var key = ClaudeKey.Create();

        Assert.StartsWith("gandrius_", key.ToText(), StringComparison.Ordinal);
        Assert.True(ClaudeKey.TryRead(key.ToText(), out var read));
        Assert.Equal(key.Hash, read.Hash);
        Assert.NotEqual(key.Hash, ClaudeKey.Create().Hash);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("gandrius_")]
    [InlineData("gandrius_c2hvcnQ")]
    [InlineData("gandrius_not base64")]
    [InlineData("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA")]
    public void RefusesWhatIsNoKey(string? text) => Assert.False(ClaudeKey.TryRead(text, out _));

    [Theory]
    [InlineData(" My Claude ", "My Claude")]
    [InlineData("  ", null)]
    [InlineData("My\nClaude", null)]
    [InlineData("A name that is much too long for a list of keys", null)]
    public void ANameIsOneShortLine(string typed, string? expected) =>
        Assert.Equal(expected, KeyName.TryRead(typed, out var name) ? name.Value : null);
}
