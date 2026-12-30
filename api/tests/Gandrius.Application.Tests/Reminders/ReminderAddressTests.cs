using Gandrius.Application.Accounts;
using Gandrius.Application.Reminders;

namespace Gandrius.Application.Tests.Reminders;

public sealed class ReminderAddressTests
{
    private static readonly WayToSignIn Google = new("google", "ona@example.com");
    private static readonly WayToSignIn Code = new(WayToSignIn.Email, "other@example.com");

    [Fact]
    public void IsTheOneThatGetsTheCodes()
    {
        Assert.Equal("other@example.com", ReminderAddress.Of([Google, Code])?.Value);
        Assert.Equal("other@example.com", ReminderAddress.Of([Code, Google])?.Value);
    }

    [Fact]
    public void IsOtherwiseTheOneFromGoogle()
    {
        Assert.Equal("ona@example.com", ReminderAddress.Of([Google])?.Value);
        Assert.Null(ReminderAddress.Of([Google with { Address = null }]));
        Assert.Null(ReminderAddress.Of([]));
    }
}
