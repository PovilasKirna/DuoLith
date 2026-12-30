using System.Security.Cryptography;
using Gandrius.Application.Progress;

namespace Gandrius.Application.Tests.Progress;

public sealed class GuestKeyTests
{
    [Fact]
    public void KeepsOnlyTheHash()
    {
        Assert.True(GuestKey.TryRead(new string('A', 43), out var key));
        Assert.Equal(SHA256.HashData(new byte[32]), key.Hash);
    }

    [Theory]
    [InlineData("")]
    [InlineData("password")]
    [InlineData("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA")]
    [InlineData("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA")]
    [InlineData("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+A")]
    public void RefusesWhatIsNot32BytesInBase64Url(string text) => Assert.False(GuestKey.TryRead(text, out _));
}
