using System.Net;
using Gandrius.Api.Progress;

namespace Gandrius.Api.Tests.Progress;

public sealed class NewGuestLimitTests
{
    [Theory]
    [InlineData("203.0.113.7", "::ffff:203.0.113.7", false)]
    [InlineData("2001:db8:1:2::1", "2001:db8:1:2:ffff::9", false)]
    [InlineData("2001:db8:1:2::1", "2001:db8:1:3::1", true)]
    [InlineData("203.0.113.7", "203.0.113.8", true)]
    public void CountsByConnection(string busy, string next, bool isAllowed)
    {
        using var limit = new NewGuestLimit();

        Assert.All(Enumerable.Range(0, NewGuestLimit.PerHour), _ => Assert.True(limit.Allows(IPAddress.Parse(busy))));

        Assert.False(limit.Allows(IPAddress.Parse(busy)));
        Assert.Equal(isAllowed, limit.Allows(IPAddress.Parse(next)));
    }
}
