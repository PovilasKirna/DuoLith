using System.Reflection;
using Gandrius.Application.Accounts;
using Microsoft.Extensions.Logging.Abstractions;

namespace Gandrius.Application.Tests.Accounts;

public sealed class WelcomeNewcomerTests
{
    /// <summary>They are waiting to be signed in.</summary>
    [Fact]
    public async Task DoesNotWaitLongForASlowService()
    {
        var clock = new HurriedClock();
        var welcome = new WelcomeNewcomer(
            DispatchProxy.Create<IAccountEmails, NeverAnswers>(), clock, NullLogger<WelcomeNewcomer>.Instance);

        await welcome.ExecuteAsync(new ProvenIdentity(WayToSignIn.Email, "ona@example.com", VerifiedEmail: null))
            .WaitAsync(TimeSpan.FromSeconds(30));

        Assert.Equal(TimeSpan.FromSeconds(3), clock.Waited);
    }

    /// <summary>Every wait is over at once.</summary>
    private sealed class HurriedClock : TimeProvider
    {
        public TimeSpan Waited { get; private set; }

        public override ITimer CreateTimer(TimerCallback callback, object? state, TimeSpan dueTime, TimeSpan period)
        {
            Waited = dueTime;
            return base.CreateTimer(callback, state, TimeSpan.FromMilliseconds(1), period);
        }
    }

    /// <summary>Can send, but every email goes on until it's called off.</summary>
    public class NeverAnswers : DispatchProxy
    {
        protected override object? Invoke(MethodInfo? targetMethod, object?[]? args) =>
            targetMethod!.Name == nameof(IAccountEmails.SendWelcomeAsync)
                ? Task.Delay(Timeout.Infinite, (CancellationToken)args![1]!)
                : true;
    }
}
