using System.Reflection;
using Gandrius.Application.Accounts;
using Gandrius.Application.Progress;
using Microsoft.Extensions.Logging.Abstractions;

namespace Gandrius.Application.Tests.Accounts;

public sealed class SignInWithCodeTests
{
    /// <summary>Two requests with one code: the other one makes the account, and welcomes them.</summary>
    [Theory]
    [InlineData(false, CodeOutcome.SignedIn, 1)]
    [InlineData(true, CodeOutcome.Ended, 0)]
    public async Task OnlyTheRequestThatSignsThemInSendsAWelcome(bool isUndone, CodeOutcome outcome, int welcomes)
    {
        var emails = DispatchProxy.Create<IAccountEmails, Emails>();
        var signIn = new SignInWithCode(
            new Codes(isUndone),
            DispatchProxy.Create<IAccountStore, NewAccounts>(),
            new WelcomeNewcomer(emails, TimeProvider.System, NullLogger<WelcomeNewcomer>.Instance),
            TimeProvider.System);
        Assert.True(EmailAddress.TryRead("ona@example.com", out var address));

        var result = await signIn.ExecuteAsync(
            address, BrowserSecret.Create(), "123456", guest: null, mayCreate: true, CancellationToken.None);

        Assert.Equal(outcome, result.Outcome);
        Assert.Equal(welcomes, ((Emails)emails).Welcomes);
    }

    /// <param name="isUndone">The transaction fails, and meanwhile another request has used the code.</param>
    private sealed class Codes(bool isUndone) : IEmailCodeStore
    {
        public Task<CodeCheck> CheckAsync(
            EmailAddress address, BrowserSecret browser, string code, DateTimeOffset now, CancellationToken cancellationToken) =>
            Task.FromResult(new CodeCheck(IsRight: true, TriesLeft: 5));

        public async Task<T?> UseAsync<T>(
            BrowserSecret browser,
            DateTimeOffset now,
            Func<CancellationToken, Task<T>> work,
            CancellationToken cancellationToken)
            where T : class
        {
            var result = await work(cancellationToken);
            return isUndone ? null : result;
        }

        public Task<CodeRequest> CreateAsync(
            EmailAddress address, string visitor, DateTimeOffset now, CancellationToken cancellationToken) =>
            throw new NotSupportedException();

        public Task ForgetOldAsync(DateTimeOffset now, CancellationToken cancellationToken) =>
            throw new NotSupportedException();
    }

    /// <summary>Nobody has been here before.</summary>
    public class NewAccounts : DispatchProxy
    {
        protected override object? Invoke(MethodInfo? targetMethod, object?[]? args) =>
            targetMethod!.Name == nameof(IAccountStore.SignInAsync)
                ? Task.FromResult<SignedIn?>(new SignedIn(new RememberedLearner(Guid.NewGuid(), Guid.NewGuid()), IsNew: true))
                : throw new NotSupportedException(targetMethod.Name);
    }

    public class Emails : DispatchProxy
    {
        public int Welcomes { get; private set; }

        protected override object? Invoke(MethodInfo? targetMethod, object?[]? args)
        {
            if (targetMethod!.Name != nameof(IAccountEmails.SendWelcomeAsync))
            {
                return true;
            }

            Welcomes++;
            return Task.CompletedTask;
        }
    }
}
