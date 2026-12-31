using System.Collections.Concurrent;
using System.Globalization;
using System.Net;
using System.Text.Json;
using System.Text.RegularExpressions;
using Gandrius.Application.Accounts;
using Gandrius.Application.Admin;
using Gandrius.Application.Emails;
using Gandrius.Application.Reminders;
using Gandrius.Infrastructure.Email;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace Gandrius.Infrastructure.Tests.Email;

public sealed class ResendEmailsTests : IDisposable
{
    private readonly FakeResend _resend = new();
    private readonly LogLines _log = new();
    private readonly FakeCounter _counter = new();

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
        Assert.Equal(["AccountDeleted NotSent", "AccountDeleted Sent"], _counter.Counted.Order(StringComparer.Ordinal));
    }

    [Fact]
    public async Task NobodyWaitsLongerBecauseOfTheCount()
    {
        using var patience = new CancellationTokenSource();
        _counter.Work = async () =>
        {
            await patience.CancelAsync();
            await new TaskCompletionSource().Task;
        };

        await Emails("re_test", orToLog: false).SendWelcomeAsync(Ona(), patience.Token).WaitAsync(TimeSpan.FromSeconds(5));

        Assert.Equal(["Welcome Sent"], _counter.Counted);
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
    [InlineData(null, Role.Editor, "You’re an editor of Gandrius now", "Lina is an editor now")]
    [InlineData(Role.Editor, Role.Admin, "You’re an admin of Gandrius now", "Lina is an admin now")]
    [InlineData(Role.Admin, null, "You’re no longer an admin of Gandrius", "Lina is no longer an admin")]
    public async Task ThePersonAndEveryAdminHearAboutARole(Role? before, Role? after, string toPerson, string toAdmins)
    {
        Assert.True(MemberName.TryRead("Lina", out var name));
        var news = new RoleNews(
            name, By: "Ona", before, after, [Read("lina@example.com")], [Read("ona@example.com"), Read("jonas@example.com")]);

        await Services("re_test", orToLog: false).GetRequiredService<IRoleEmails>().SendAsync(news, DateTimeOffset.UnixEpoch);

        var emails = _resend.Requests.Select(request => JsonDocument.Parse(request.Body).RootElement).ToList();
        Assert.Equal(
            [$"jonas@example.com {toAdmins}", $"lina@example.com {toPerson}", $"ona@example.com {toAdmins}"],
            emails.Select(email => $"{email.GetProperty("to")[0].GetString()} {email.GetProperty("subject").GetString()}").Order());
        Assert.All(emails, email =>
        {
            Assert.Contains("Ona", email.GetProperty("text").GetString(), StringComparison.Ordinal);
            Assert.DoesNotContain("{{", email.GetProperty("html").GetString(), StringComparison.Ordinal);
        });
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

    [Fact]
    public async Task AReminderCanBeSwitchedOffFromTheMailProgram()
    {
        _resend.Used = (Today: 12, Month: 345);

        Assert.Equal(new EmailAnswer(EmailOutcome.Sent, 12, 345), await RemindAsync());

        var email = JsonDocument.Parse(Assert.Single(_resend.Requests).Body).RootElement;
        Assert.Equal("Your 7-day streak ends tonight", email.GetProperty("subject").GetString());
        var headers = email.GetProperty("headers");
        Assert.Equal(
            "<https://gandrius.povilaskirna.com/api/emails/off/-_8/streak>", headers.GetProperty("List-Unsubscribe").GetString());
        Assert.Equal("List-Unsubscribe=One-Click", headers.GetProperty("List-Unsubscribe-Post").GetString());
        foreach (var body in (string[])["html", "text"])
        {
            var text = email.GetProperty(body).GetString();
            Assert.Contains("https://gandrius.povilaskirna.com/emails/off/-_8/streak", text, StringComparison.Ordinal);
            Assert.DoesNotContain("{{", text, StringComparison.Ordinal);
        }
    }

    [Theory]
    [InlineData("2026-12-21", 1234, 0, "21 to 27 December. Well done!", "Ready to review: no lines.")]
    [InlineData("2026-12-28", 10, 1, "28 December to 3 January. Well done!", "Ready to review: 1 line.")]
    [InlineData("2026-11-30", 10, 1200, "30 November to 6 December. Well done!", "Ready to review: 1,200 lines.")]
    public async Task TheSummarySaysWhatHappenedInTheWeek(
        string monday, int xp, int ready, string dates, string review)
    {
        await RemindAsync(new WeekEmail(
            DateOnly.Parse(monday, CultureInfo.InvariantCulture),
            [true, false, false, false, true, false, true],
            xp,
            NewLines: 21,
            ready));

        var email = JsonDocument.Parse(Assert.Single(_resend.Requests).Body).RootElement;
        Assert.Equal(
            string.Create(CultureInfo.InvariantCulture, $"Your week in Lithuanian: {xp:N0} XP"),
            email.GetProperty("subject").GetString());
        var (html, text) = (email.GetProperty("html").GetString()!, email.GetProperty("text").GetString()!);
        Assert.Contains(dates, text, StringComparison.Ordinal);
        Assert.Contains(review, text, StringComparison.Ordinal);
        Assert.Contains("21", text, StringComparison.Ordinal);
        Assert.Contains("/emails/off/-_8/week", text, StringComparison.Ordinal);
        Assert.Equal(
            ["done", "missed", "missed", "missed", "done", "missed", "done"],
            Regex.Matches(html, @"/day-(\w+)\.png").Select(match => match.Groups[1].Value));
        Assert.DoesNotContain("{{", html + text, StringComparison.Ordinal);
    }

    [Fact]
    public async Task AfterABreakItShowsALine()
    {
        await RemindAsync(new AwayEmail("Labai skanu!", "Very tasty!"));

        var email = JsonDocument.Parse(Assert.Single(_resend.Requests).Body).RootElement;
        foreach (var body in (string[])["html", "text"])
        {
            var text = email.GetProperty(body).GetString();
            Assert.Contains("Labai skanu!", text, StringComparison.Ordinal);
            Assert.Contains("Very tasty!", text, StringComparison.Ordinal);
            Assert.Contains("/emails/off/-_8/away", text, StringComparison.Ordinal);
            Assert.DoesNotContain("{{", text, StringComparison.Ordinal);
        }
    }

    [Fact]
    public async Task TheWelcomeSaysWhereToChooseEmails()
    {
        await Emails("re_test", orToLog: false).SendWelcomeAsync(Ona(), default);

        var email = JsonDocument.Parse(Assert.Single(_resend.Requests).Body).RootElement;
        Assert.Equal("Labas! Your account is ready", email.GetProperty("subject").GetString());
        foreach (var body in (string[])["html", "text"])
        {
            var text = email.GetProperty(body).GetString();
            Assert.Contains(
                "https://gandrius.povilaskirna.com/settings/notifications", text, StringComparison.Ordinal);
            Assert.DoesNotContain("{{", text, StringComparison.Ordinal);
        }
    }

    [Fact]
    public async Task ACodeCannotBeSwitchedOff()
    {
        await SendAsync();
        Assert.False(JsonDocument.Parse(Assert.Single(_resend.Requests).Body).RootElement.TryGetProperty("headers", out _));
    }

    [Theory]
    [InlineData(HttpStatusCode.UnprocessableEntity, "{}", EmailOutcome.Refused)]
    [InlineData(HttpStatusCode.TooManyRequests, """{ "name": "rate_limit_exceeded" }""", EmailOutcome.Refused)]
    [InlineData(HttpStatusCode.TooManyRequests, """{ "name": "daily_quota_exceeded" }""", EmailOutcome.NoneLeft)]
    [InlineData(HttpStatusCode.TooManyRequests, """{ "name": "monthly_quota_exceeded" }""", EmailOutcome.NoneLeft)]
    [InlineData(HttpStatusCode.InternalServerError, "{}", EmailOutcome.Unknown)]
    [InlineData(null, "", EmailOutcome.Unknown)]
    public async Task AReminderSaysWhatBecameOfIt(HttpStatusCode? status, string answer, EmailOutcome expected)
    {
        for (var attempt = 0; attempt < 3; attempt++)
        {
            _resend.Answers.Enqueue(status is { } known ? (known, answer) : null);
        }

        Assert.Equal(new EmailAnswer(expected), await RemindAsync());
    }

    [Fact]
    public async Task ANoAfterAnAttemptWithoutAnAnswerIsNotSure()
    {
        _resend.Answers.Enqueue(null);
        _resend.Answers.Enqueue((HttpStatusCode.UnprocessableEntity, "{}"));

        Assert.Equal(EmailOutcome.Unknown, (await RemindAsync()).Outcome);
    }

    private static EmailAddress Ona() => Read("ona@example.com");

    private static EmailAddress Read(string text)
    {
        Assert.True(EmailAddress.TryRead(text, out var address));
        return address;
    }

    private Task<bool> SendAsync() => Emails("re_test", orToLog: true).SendCodeAsync(Ona(), "012345", default);

    private Task<EmailAnswer> RemindAsync(ReminderEmail? email = null) => Services("re_test", orToLog: false)
        .GetRequiredService<IReminderEmails>()
        .SendAsync(Ona(), email ?? new StreakEmail(7), offKey: [0xfb, 0xff], default);

    private sealed class FakeCounter : IEmailCounter
    {
        public ConcurrentQueue<string> Counted { get; } = new();

        public bool Knows(string email) => true;

        /// <summary>What counting takes, when it isn't done at once.</summary>
        public Func<Task> Work { get; set; } = () => Task.CompletedTask;

        public Task CountAsync(string email, EmailEvent what)
        {
            Counted.Enqueue($"{email} {what}");
            return Work();
        }
    }

    private IAccountEmails Emails(string? key, bool orToLog) =>
        Services(key, orToLog).GetRequiredService<IAccountEmails>();

    private ServiceProvider Services(string? key, bool orToLog)
    {
        var services = new ServiceCollection()
            .AddSingleton<IConfiguration>(new ConfigurationBuilder()
                .AddInMemoryCollection([new("RESEND_API_KEY", key)]).Build())
            .AddLogging(logging => logging.AddProvider(_log)
                .AddFilter("System.Net.Http", LogLevel.None))
            .AddSingleton<IEmailCounter>(_counter)
            .AddEmails(orToLog);
        services.AddHttpClient<ResendEmails>().ConfigurePrimaryHttpMessageHandler(() => _resend);
        return services.BuildServiceProvider();
    }

    /// <summary>Gives its answers one after the other, and then says yes. Null is a connection that drops.</summary>
    private sealed class FakeResend : HttpMessageHandler
    {
        public Queue<(HttpStatusCode Status, string Body)?> Answers { get; } = new();

        public List<(HttpRequestMessage Request, string Body)> Requests { get; } = [];

        /// <summary>How many emails it says were used. By default it doesn't say.</summary>
        public (int Today, int Month)? Used { get; set; }

        protected override async Task<HttpResponseMessage> SendAsync(
            HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Requests.Add((request, await request.Content!.ReadAsStringAsync(cancellationToken)));
            var (status, body) = Answers.TryDequeue(out var answer)
                ? answer ?? throw new HttpRequestException("No connection")
                : (HttpStatusCode.OK, """{ "id": "1" }""");
            var response = new HttpResponseMessage(status) { Content = new StringContent(body) };
            if (Used is { } used)
            {
                response.Headers.Add("x-resend-daily-quota", $"{used.Today}");
                response.Headers.Add("x-resend-monthly-quota", $"{used.Month}");
            }

            return response;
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
