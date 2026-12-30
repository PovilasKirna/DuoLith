using Gandrius.Application.Accounts;
using Gandrius.Infrastructure.Accounts;
using Gandrius.Tests.Support;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

namespace Gandrius.Infrastructure.Tests.Accounts;

public sealed class EmailCodeTests : AccountTest
{
    private const string Home = "192.0.2.1";

    private static readonly EmailAddress OnaAddress = Address("ona@example.com");
    private static readonly EmailAddress JonasAddress = Address("jonas@example.com");

    [PostgresFact]
    public async Task TheRightCodeSignsInOnce()
    {
        var code = await SendAsync(OnaAddress, Now.AddMinutes(-5));
        Assert.Matches("^[0-9]{6}$", code.Digits);

        var signedIn = await SignInAsync(code);

        Assert.Equal(CodeOutcome.SignedIn, signedIn.Outcome);
        Assert.True(await IsStillValidAsync(signedIn.Learner!));
        Assert.Equal(CodeOutcome.Ended, (await SignInAsync(code)).Outcome);
        Assert.Equal(new WayToSignIn("email", "ona@example.com"), Assert.Single(await FindWaysAsync(signedIn.Learner!.Id)));

        // The next time, with a new code, it's the same person.
        var again = await SignInAsync(await SendAsync(OnaAddress), mayCreate: false);
        Assert.Equal(signedIn.Learner, again.Learner);
    }

    [PostgresFact]
    public async Task ACodeStillWorksWhenSigningInFailed()
    {
        var code = await SendAsync(OnaAddress);
        await Database.ExecuteAsync("ALTER TABLE accounts.users ADD CONSTRAINT nobody CHECK (false)");
        await Assert.ThrowsAsync<DbUpdateException>(() => SignInAsync(code));

        await Database.ExecuteAsync("ALTER TABLE accounts.users DROP CONSTRAINT nobody");
        Assert.Equal(CodeOutcome.SignedIn, (await SignInAsync(code)).Outcome);
    }

    [PostgresFact]
    public async Task SomeoneNewIsAskedFirstAndKeepsWhatTheyDidAsAGuest()
    {
        // Ona has used Google before, with the same address.
        var google = await SignInAsync(Ona, guest: null);
        var guest = await FindLearnerAsync();
        var code = await SendAsync(OnaAddress);

        Assert.Equal(new CodeSignIn(CodeOutcome.NoAccount), await SignInAsync(code, guest, mayCreate: false));
        var signedIn = await SignInAsync(code, guest, mayCreate: true);

        Assert.Equal(guest, signedIn.Learner!.Id);
        Assert.NotEqual(google.Id, signedIn.Learner.Id);

        // Someone who asks to be erased with this address means both.
        var found = await RunAsync<IAccountStore, IReadOnlyList<LearnerWithAccount>>(
            accounts => accounts.FindByAddressAsync("Ona@Example.com", default));
        Assert.Equal(new[] { google.Id, guest }.Order(), found.Select(each => each.Id).Order());
    }

    [PostgresFact]
    public async Task FiveWrongTriesEndACode()
    {
        var code = await SendAsync(OnaAddress);
        var wrong = code with { Digits = code.Digits == "123456" ? "654321" : "123456" };

        // Also when they come at once.
        var tries = await Task.WhenAll(Enumerable.Range(0, 5).Select(_ => SignInAsync(wrong)));

        Assert.Equal([4, 3, 2, 1, 0], tries.Select(each => each.TriesLeft).OrderDescending());
        Assert.Equal(1, tries.Count(each => each.Outcome == CodeOutcome.Ended));
        Assert.Equal(CodeOutcome.Ended, (await SignInAsync(code)).Outcome);
    }

    [PostgresFact]
    public async Task NothingCountsTwiceWhenTheAnswerOfTheDatabaseGetsLost()
    {
        Watch.LoseNextCommit = true;
        var code = await SendAsync(OnaAddress);
        Assert.False(Watch.LoseNextCommit);

        Watch.LoseNextCommit = true;
        var wrong = await SignInAsync(code with { Digits = code.Digits == "123456" ? "654321" : "123456" });
        Assert.Equal(new CodeSignIn(CodeOutcome.Wrong, TriesLeft: 4), wrong);
        Assert.False(Watch.LoseNextCommit);

        var times = 0;
        var used = await RunAsync<IEmailCodeStore, string?>(codes => codes.UseAsync(
            code.Browser,
            Now,
            _ =>
            {
                Watch.LoseNextCommit = times++ == 0;
                return Task.FromResult("signed in");
            },
            default));
        Assert.Equal(("signed in", 1), (used, times));
        Assert.Equal(CodeOutcome.Ended, (await SignInAsync(code)).Outcome);
        Assert.Equal(
            "SignInCode 1",
            await Database.QueryAsync<string>(
                "SELECT string_agg(email || ' ' || times, ', ') FROM accounts.email_counts WHERE what = 'CodeUsed'"));
    }

    [PostgresFact]
    public async Task ACodeOnlyWorksForItsAddressAndInItsBrowser()
    {
        var (ona, jonas) = (await SendAsync(OnaAddress), await SendAsync(JonasAddress));

        Assert.Equal(CodeOutcome.Wrong, (await SignInAsync(ona, address: JonasAddress)).Outcome);
        Assert.Equal(CodeOutcome.Ended, (await SignInAsync(ona with { Browser = BrowserSecret.Create() })).Outcome);
        if (ona.Digits != jonas.Digits)
        {
            Assert.Equal(CodeOutcome.Wrong, (await SignInAsync(jonas with { Browser = ona.Browser })).Outcome);
        }

        Assert.Equal(CodeOutcome.SignedIn, (await SignInAsync(ona)).Outcome);
    }

    [PostgresFact]
    public async Task ACodeEndsAfterTenMinutesOrWithTheNextOne()
    {
        var old = await SendAsync(OnaAddress, Now.AddMinutes(-10));
        Assert.Equal(CodeOutcome.Ended, (await SignInAsync(old)).Outcome);

        var replaced = await SendAsync(OnaAddress, Now.AddMinutes(-9));
        var latest = await SendAsync(OnaAddress, Now.AddMinutes(-8));
        Assert.Equal(CodeOutcome.Ended, (await SignInAsync(replaced)).Outcome);
        Assert.Equal(CodeOutcome.SignedIn, (await SignInAsync(latest)).Outcome);
    }

    [PostgresFact]
    public async Task AnAddressGetsOneCodeAMinuteAndTenADay()
    {
        var start = Now.AddHours(-20);

        // Also when they come at once, from several places.
        var first = await Task.WhenAll(
            Enumerable.Range(0, 5).Select(place => AskAsync(OnaAddress, start, $"192.0.2.{place}")));
        Assert.Single(first, each => each.Code is not null);
        Assert.Equal(TimeSpan.FromSeconds(20), (await AskAsync(OnaAddress, start.AddSeconds(40))).Wait);

        for (var minute = 1; minute < 10; minute++)
        {
            await SendAsync(OnaAddress, start.AddMinutes(minute));
        }

        Assert.Equal(TimeSpan.FromHours(23), (await AskAsync(OnaAddress, start.AddHours(1))).Wait);
        await SendAsync(JonasAddress, start.AddHours(1));
        await SendAsync(OnaAddress, start.AddDays(1));
    }

    [PostgresFact]
    public async Task AVisitorGetsThirtyADay()
    {
        for (var person = 0; person < 30; person++)
        {
            await SendAsync(Address($"person{person}@example.com"), Now.AddMinutes(person));
        }

        Assert.Equal(TimeSpan.FromHours(23), (await AskAsync(OnaAddress, Now.AddHours(1))).Wait);
        Assert.NotNull((await AskAsync(OnaAddress, Now.AddHours(1), "192.0.2.2")).Code);
    }

    [PostgresFact]
    public async Task TheDatabaseHasNeitherTheAddressNorTheCode()
    {
        var code = await SendAsync(OnaAddress);
        var row = await Database.QueryAsync<string>(
            "SELECT concat_ws(' ', encode(browser_hash, 'escape'), encode(address_hash, 'escape'), encode(visitor_hash, 'escape'), encode(code_hash, 'escape')) FROM accounts.email_codes");
        foreach (var secret in new[] { code.Digits, OnaAddress.Value, Home, code.Browser.ToText() })
        {
            Assert.DoesNotContain(secret, row, StringComparison.Ordinal);
        }
    }

    [PostgresFact]
    public Task OldCodesAreForgottenAlsoWhenNobodyAsksForOne() => RunAsync<IServiceProvider>(async services =>
    {
        await SendAsync(OnaAddress, Now.AddDays(-1));
        await SendAsync(JonasAddress, Now.AddDays(-1).AddMinutes(1));

        var forgetting = Assert.Single(services.GetServices<IHostedService>().OfType<ForgetEmailCodes>());
        await forgetting.StartAsync(default);
        for (var tries = 0; tries < 100 && await CountAsync() == 2; tries++)
        {
            await Task.Delay(50);
        }

        await forgetting.StopAsync(default);
        Assert.Equal(1, await CountAsync());
    });

    private Task<long> CountAsync() => Database.QueryAsync<long>("SELECT count(*) FROM accounts.email_codes");

    private static EmailAddress Address(string text)
    {
        Assert.True(EmailAddress.TryRead(text, out var address));
        return address;
    }

    private Task<CodeRequest> AskAsync(EmailAddress address, DateTimeOffset at, string visitor = Home) =>
        RunAsync<IEmailCodeStore, CodeRequest>(codes => codes.CreateAsync(address, visitor, at, default));

    private async Task<NewCode> SendAsync(EmailAddress address, DateTimeOffset? at = null)
    {
        var request = await AskAsync(address, at ?? Now);
        Assert.NotNull(request.Code);
        return request.Code;
    }

    private Task<CodeSignIn> SignInAsync(
        NewCode code, Guid? guest = null, bool mayCreate = true, EmailAddress? address = null) =>
        RunAsync<SignInWithCode, CodeSignIn>(signIn => signIn.ExecuteAsync(
            address ?? OnaAddress, code.Browser, code.Digits, guest, mayCreate, default));

    private Task<IReadOnlyList<WayToSignIn>> FindWaysAsync(Guid learner) =>
        RunAsync<IAccountStore, IReadOnlyList<WayToSignIn>>(accounts => accounts.FindWaysToSignInAsync(learner, default));
}
