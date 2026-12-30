using System.Net;
using System.Text.Json;
using Gandrius.Application.Accounts;
using Gandrius.Infrastructure.Email;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace Gandrius.Infrastructure.Tests.Email;

public sealed class ResendEmailsTests : IDisposable
{
    private readonly FakeResend _resend = new();
    private readonly LogLines _log = new();

    public void Dispose()
    {
        _resend.Dispose();
        _log.Dispose();
    }

    [Fact]
    public async Task ACodeIsSentToTheAddress()
    {
        Assert.True(await SendAsync());

        var (request, body) = Assert.Single(_resend.Requests);
        Assert.Equal("https://api.resend.com/emails", request.RequestUri!.ToString());
        Assert.Equal("Bearer re_test", request.Headers.Authorization!.ToString());
        Assert.NotEmpty(request.Headers.UserAgent);
        var email = JsonDocument.Parse(body).RootElement;
        Assert.Equal("Gandrius <gandrius@povilaskirna.com>", email.GetProperty("from").GetString());
        Assert.Equal("ona@example.com", Assert.Single(email.GetProperty("to").EnumerateArray()).GetString());
        Assert.Equal("012345 is your Gandrius code", email.GetProperty("subject").GetString());
        Assert.Contains("012345", email.GetProperty("html").GetString(), StringComparison.Ordinal);
        Assert.Contains("012345", email.GetProperty("text").GetString(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task AProblemThatPassesIsTriedAgainAsTheSameEmail()
    {
        _resend.Answers.Enqueue(null);
        _resend.Answers.Enqueue((HttpStatusCode.TooManyRequests, """{ "name": "rate_limit_exceeded" }"""));

        Assert.True(await SendAsync());

        Assert.Equal(3, _resend.Requests.Count);
        Assert.Single(_resend.Requests.Select(each => each.Request.Headers.GetValues("Idempotency-Key").Single()).Distinct());
        Assert.Empty(_log.Lines);
    }

    [Fact]
    public async Task AnEmailThatIsStillBeingSentIsAskedAboutAgain()
    {
        _resend.Answers.Enqueue(null);
        _resend.Answers.Enqueue((HttpStatusCode.Conflict, """{ "name": "concurrent_idempotent_requests" }"""));

        Assert.True(await SendAsync());

        Assert.Equal(3, _resend.Requests.Count);
    }

    [Theory]
    [InlineData(HttpStatusCode.Conflict, """{ "name": "invalid_idempotent_request" }""", 1, "409 invalid_idempotent_request")]
    [InlineData(HttpStatusCode.UnprocessableEntity, """{ "name": 422 }""", 1, "422 ")]
    [InlineData(HttpStatusCode.Forbidden, """{ "name": "validation_error", "message": "ona@example.com" }""", 1, "403 validation_error")]
    [InlineData(HttpStatusCode.TooManyRequests, """{ "name": "daily_quota_exceeded" }""", 1, "429 daily_quota_exceeded")]
    [InlineData(HttpStatusCode.BadGateway, "<html>", 3, "502 ")]
    [InlineData(HttpStatusCode.InternalServerError, "[]", 3, "500 ")]
    public async Task WhatCannotBeSentIsInTheLogWithoutTheAddress(
        HttpStatusCode status, string answer, int attempts, string reason)
    {
        for (var attempt = 0; attempt < attempts; attempt++)
        {
            _resend.Answers.Enqueue((status, answer));
        }

        Assert.False(await SendAsync());

        Assert.Equal(attempts, _resend.Requests.Count);
        Assert.Equal(
            $"The email SignInCode wasn't sent after {attempts} attempts: {reason}", Assert.Single(_log.Lines));
    }

    [Fact]
    public async Task WithoutAKeyOnlyADevelopersComputerCanSend()
    {
        Assert.False(Emails(key: null, orToLog: false).CanSend);

        var logged = Emails(key: null, orToLog: true);
        Assert.True(logged.CanSend);
        Assert.True(await logged.SendCodeAsync(Ona(), "012345", default));
        Assert.Empty(_resend.Requests);
        Assert.Contains("012345", Assert.Single(_log.Lines), StringComparison.Ordinal);
    }

    [Fact]
    public async Task EveryAddressHearsThatTheAccountIsDeletedAlsoWhenOneCannot()
    {
        _resend.Answers.Enqueue((HttpStatusCode.UnprocessableEntity, "{}"));
        var at = new DateTimeOffset(2027, 1, 1, 0, 5, 0, TimeSpan.FromHours(2));

        await Emails("re_test", orToLog: false).SendDeletedAsync(
            [Read("ona@example.com"), Read("ona@example.org")], at, "Safari on an iPhone");

        var emails = _resend.Requests.Select(each => JsonDocument.Parse(each.Body).RootElement).ToList();
        Assert.Equal(["ona@example.com", "ona@example.org"], emails.Select(each => each.GetProperty("to")[0].GetString()));
        Assert.All(emails, email =>
        {
            Assert.Equal("Your account is deleted", email.GetProperty("subject").GetString());
            Assert.Contains("31 Dec 2026, 22:05 UTC", email.GetProperty("text").GetString(), StringComparison.Ordinal);
            Assert.Contains("Safari on an iPhone", email.GetProperty("html").GetString(), StringComparison.Ordinal);
        });
        Assert.Contains("AccountDeleted wasn't sent", Assert.Single(_log.Lines), StringComparison.Ordinal);
    }

    [Fact]
    public async Task ANewWayToSignInIsNamed()
    {
        await Emails("re_test", orToLog: false).SendWayAddedAsync(
            [Read("ona@example.com")], "o'na@example.org", DateTimeOffset.UnixEpoch, "Safari on an iPhone");

        var email = JsonDocument.Parse(Assert.Single(_resend.Requests).Body).RootElement;
        Assert.Equal("A new way to sign in was added", email.GetProperty("subject").GetString());
        Assert.Contains("o'na@example.org", email.GetProperty("text").GetString(), StringComparison.Ordinal);
        Assert.Contains("o&#39;na@example.org", email.GetProperty("html").GetString(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task TheOwnerHearsAboutANewPasskey()
    {
        await Emails("re_test", orToLog: false).SendPasskeyAddedAsync(
            [Read("ona@example.com")], DateTimeOffset.UnixEpoch, "Safari on an iPhone");

        var email = JsonDocument.Parse(Assert.Single(_resend.Requests).Body).RootElement;
        Assert.Equal("You have a new passkey", email.GetProperty("subject").GetString());
        Assert.Contains("Safari on an iPhone", email.GetProperty("text").GetString(), StringComparison.Ordinal);
        Assert.DoesNotContain("{{", email.GetProperty("html").GetString(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task TheOwnerHearsWhenTwoStepSignInIsOff()
    {
        await Emails("re_test", orToLog: false).SendTwoStepOffAsync(
            [Read("ona@example.com")], DateTimeOffset.UnixEpoch, "Safari on an iPhone");

        var email = JsonDocument.Parse(Assert.Single(_resend.Requests).Body).RootElement;
        Assert.Equal("Two-step sign-in was switched off", email.GetProperty("subject").GetString());
        Assert.Contains("Safari on an iPhone", email.GetProperty("text").GetString(), StringComparison.Ordinal);
        Assert.DoesNotContain("{{", email.GetProperty("html").GetString(), StringComparison.Ordinal);
    }

    [Theory]
    [InlineData(9, "9 recovery codes")]
    [InlineData(1, "1 recovery code")]
    [InlineData(0, "No recovery codes")]
    public async Task TheOwnerHearsHowManyRecoveryCodesAreLeft(int left, string words)
    {
        await Emails("re_test", orToLog: false).SendRecoveryCodeUsedAsync(
            [Read("ona@example.com")], left, DateTimeOffset.UnixEpoch, "Safari on an iPhone");

        var email = JsonDocument.Parse(Assert.Single(_resend.Requests).Body).RootElement;
        Assert.Equal("A recovery code was used", email.GetProperty("subject").GetString());
        Assert.Contains($"{words}\n", email.GetProperty("text").GetString(), StringComparison.Ordinal);
        Assert.DoesNotContain("{{", email.GetProperty("html").GetString(), StringComparison.Ordinal);
    }

    private static EmailAddress Ona() => Read("ona@example.com");

    private static EmailAddress Read(string text)
    {
        Assert.True(EmailAddress.TryRead(text, out var address));
        return address;
    }

    private Task<bool> SendAsync() => Emails("re_test", orToLog: true).SendCodeAsync(Ona(), "012345", default);

    private IAccountEmails Emails(string? key, bool orToLog)
    {
        var services = new ServiceCollection()
            .AddSingleton<IConfiguration>(new ConfigurationBuilder()
                .AddInMemoryCollection([new("RESEND_API_KEY", key)]).Build())
            .AddLogging(logging => logging.AddProvider(_log)
                .AddFilter("System.Net.Http", LogLevel.None))
            .AddEmails(orToLog);
        services.AddHttpClient<ResendEmails>().ConfigurePrimaryHttpMessageHandler(() => _resend);
        return services.BuildServiceProvider().GetRequiredService<IAccountEmails>();
    }

    /// <summary>Gives its answers one after the other, and then says yes. Null is a connection that drops.</summary>
    private sealed class FakeResend : HttpMessageHandler
    {
        public Queue<(HttpStatusCode Status, string Body)?> Answers { get; } = new();

        public List<(HttpRequestMessage Request, string Body)> Requests { get; } = [];

        protected override async Task<HttpResponseMessage> SendAsync(
            HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Requests.Add((request, await request.Content!.ReadAsStringAsync(cancellationToken)));
            var (status, body) = Answers.TryDequeue(out var answer)
                ? answer ?? throw new HttpRequestException("No connection")
                : (HttpStatusCode.OK, """{ "id": "1" }""");
            return new HttpResponseMessage(status) { Content = new StringContent(body) };
        }
    }

    private sealed class LogLines : ILoggerProvider, ILogger
    {
        public List<string> Lines { get; } = [];

        public ILogger CreateLogger(string categoryName) => this;

        public IDisposable? BeginScope<TState>(TState state)
            where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(
            LogLevel logLevel,
            EventId eventId,
            TState state,
            Exception? exception,
            Func<TState, Exception?, string> formatter) => Lines.Add(formatter(state, exception));

        public void Dispose()
        {
        }
    }
}
