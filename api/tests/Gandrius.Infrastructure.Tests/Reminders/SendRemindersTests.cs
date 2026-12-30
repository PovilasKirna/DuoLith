using System.Globalization;
using Gandrius.Application.Accounts;
using Gandrius.Application.Progress;
using Gandrius.Application.Reminders;
using Gandrius.Tests.Support;

namespace Gandrius.Infrastructure.Tests.Reminders;

/// <summary>What every run does, and the streak reminder.</summary>
public sealed class SendRemindersTests : ReminderTest
{
    [PostgresTheory]
    [InlineData("2026-12-29T16:59Z", 0)] // 18:59 in Vilnius
    [InlineData("2026-12-29T17:00Z", 1)]
    [InlineData("2026-12-29T19:59Z", 1)]
    [InlineData("2026-12-29T20:00Z", 0)] // 22:00
    public async Task GoesOutInTheEvening(string now, int expected)
    {
        await AddAsync(Ona, "Europe/Vilnius", "2026-12-27", "2026-12-28");
        Assert.Equal(expected, await RunAsync(now));
    }

    [PostgresTheory]
    [InlineData("2027-03-27T17:00Z", "2027-03-26", 1)] // The evening before summer time starts, 19:00
    [InlineData("2027-03-28T15:59Z", "2027-03-27", 0)] // The evening after, 18:59
    [InlineData("2027-03-28T16:00Z", "2027-03-27", 1)]
    [InlineData("2027-10-30T16:00Z", "2027-10-29", 1)] // The evening before it ends, 19:00
    [InlineData("2027-10-31T16:59Z", "2027-10-30", 0)] // The evening after, 18:59
    [InlineData("2027-10-31T17:00Z", "2027-10-30", 1)]
    public async Task FollowsTheClockWhenItChanges(string now, string yesterday, int expected)
    {
        var before = DateOnly.Parse(yesterday, CultureInfo.InvariantCulture).AddDays(-1);
        await AddAsync(Ona, "Europe/Vilnius", yesterday, before.ToString("O", CultureInfo.InvariantCulture));
        Assert.Equal(expected, await RunAsync(now));
    }

    [PostgresFact]
    public async Task EachGetsItInTheirOwnEvening()
    {
        // At this moment it's the 30th in Vilnius, and still the 29th in New York.
        await AddAsync(Ona, "Europe/Vilnius", "2026-12-28", "2026-12-29");
        await AddAsync(Jonas, "America/New_York", "2026-12-27", "2026-12-28");

        Assert.Equal(1, await RunAsync("2026-12-30T01:00Z"));
        Assert.Equal(1, await RunAsync("2026-12-30T18:00Z"));
        Assert.Equal([("jonas@example.com", new StreakEmail(2)), ("ona@example.com", new StreakEmail(2))], Emails.Sent);
    }

    [PostgresFact]
    public async Task WithoutATimeZoneItGoesByUtc()
    {
        await AddAsync(Ona, zone: null, "2026-12-27", "2026-12-28");
        Assert.Equal(0, await RunAsync("2026-12-29T18:00Z"));
        Assert.Equal(1, await RunAsync("2026-12-29T19:00Z"));
    }

    [PostgresTheory]
    [InlineData("2026-12-28")] // One day is no streak yet
    [InlineData("2026-12-26 2026-12-27")] // It ended yesterday
    [InlineData("2026-12-27 2026-12-28 2026-12-29")] // Today is done
    [InlineData("")]
    public async Task OnlyAStreakThatEndsTonightNeedsOne(string days)
    {
        await AddAsync(Ona, "Europe/Vilnius", days.Split(' ', StringSplitOptions.RemoveEmptyEntries));
        Assert.Equal(0, await RunAsync());
    }

    [PostgresFact]
    public async Task OnlyPeopleWhoSwitchedItOnAndAreStillHereGetOne()
    {
        var ona = await AddAsync(Ona, "Europe/Vilnius", "2026-12-27", "2026-12-28");
        await ChooseAsync(ona, new EmailChoices(false, true, true, "Europe/Vilnius"));
        Assert.Equal(0, await RunAsync());

        await ChooseAsync(ona, new EmailChoices(true, false, false, "Europe/Vilnius"));
        await Database.ExecuteAsync("UPDATE progress.learners SET deleted_at = now()");
        Assert.Equal(0, await RunAsync());
    }

    [PostgresFact]
    public async Task ItGoesToTheAddressThatGetsTheCodes()
    {
        await AddAsync(Ona, "Europe/Vilnius", "2026-12-26", "2026-12-27", "2026-12-28");
        await Database.ExecuteAsync(
            "INSERT INTO accounts.logins (login_provider, provider_key, user_id) SELECT 'email', 'other@example.com', id FROM accounts.users");

        await RunAsync();
        Assert.Equal(("other@example.com", new StreakEmail(3)), Assert.Single(Emails.Sent));
    }

    [PostgresFact]
    public async Task TwoRunsAtOnceSendOne()
    {
        await AddAsync(Ona, "Europe/Vilnius", "2026-12-27", "2026-12-28");
        var sent = await Task.WhenAll(Enumerable.Range(0, 6).Select(_ => RunAsync()));

        Assert.Equal(1, sent.Sum());
        Assert.Single(Emails.Sent);

        // An hour later too.
        Assert.Equal(0, await RunAsync("2026-12-29T18:00Z"));
    }

    [PostgresTheory]
    [InlineData(EmailOutcome.Refused, 1)]
    [InlineData(EmailOutcome.NoneLeft, 1)]
    [InlineData(EmailOutcome.Unknown, 0)] // It may have arrived
    public async Task OnlyAClearNoIsTriedAgain(EmailOutcome outcome, int later)
    {
        await AddAsync(Ona, "Europe/Vilnius", "2026-12-27", "2026-12-28");
        Emails.Answers.Enqueue(new EmailAnswer(outcome));

        Assert.Equal(0, await RunAsync());
        Assert.Equal(later, await RunAsync("2026-12-29T18:00Z"));
    }

    [PostgresTheory]
    [InlineData(EmailOutcome.Sent, 49, 2499, 2)]
    [InlineData(EmailOutcome.Sent, 50, 2499, 1)]
    [InlineData(EmailOutcome.Sent, 49, 2500, 1)]
    [InlineData(EmailOutcome.Sent, null, null, 2)]
    [InlineData(EmailOutcome.Refused, 49, 2499, 2)]
    [InlineData(EmailOutcome.NoneLeft, null, null, 1)]
    [InlineData(EmailOutcome.Unknown, null, null, 1)]
    public async Task ARunStopsToLeaveRoomForCodesOrWhenNobodyAnswers(
        EmailOutcome outcome, int? today, int? month, int asked)
    {
        await AddAsync(Ona, "Europe/Vilnius", "2026-12-27", "2026-12-28");
        await AddAsync(Jonas, "Europe/Vilnius", "2026-12-27", "2026-12-28");
        Emails.Answers.Enqueue(new EmailAnswer(outcome, today, month));

        await RunAsync();
        Assert.Equal(asked, Emails.Asked);
    }

    [PostgresFact]
    public async Task AnErrorWithOneDoesNotStopTheOthers()
    {
        await AddAsync(Ona, "Europe/Vilnius", "2026-12-27", "2026-12-28");
        await AddAsync(Jonas, "Europe/Vilnius", "2026-12-27", "2026-12-28");
        Emails.Answers.Enqueue(null);

        Assert.Equal(1, await RunAsync());
        Assert.Equal(2, Emails.Asked);
    }

    [PostgresFact]
    public async Task StreaksGoFirstWhenThereIsNoRoomForAll()
    {
        // At 08:00 on Monday in Vilnius, it's 19:00 on Sunday in Midway.
        await AddAsync(Ona, new EmailChoices(false, true, false, "Europe/Vilnius"), "2026-12-26");
        await AddAsync(Jonas, "Pacific/Midway", "2026-12-25", "2026-12-26");
        Emails.Answers.Enqueue(new EmailAnswer(EmailOutcome.Sent, UsedToday: 50));

        Assert.Equal(1, await RunAsync("2026-12-28T06:00Z"));
        Assert.Equal(("jonas@example.com", new StreakEmail(2)), Assert.Single(Emails.Sent));

        // An hour later, there's room again.
        Assert.Equal(1, await RunAsync("2026-12-28T07:00Z"));
        Assert.IsType<WeekEmail>(Emails.Sent[1].Email);
    }

    [PostgresFact]
    public async Task ARunThatGoesOnAfterTheEveningStops()
    {
        await AddAsync(Ona, "Europe/Vilnius", "2026-12-27", "2026-12-28");
        await AddAsync(Jonas, "Europe/Vilnius", "2026-12-27", "2026-12-28");
        Emails.WhileSending = () => Clock.Time = Clock.Time.AddSeconds(5);

        // Two seconds before 22:00 in Vilnius.
        Assert.Equal(1, await RunAsync("2026-12-29T19:59:58Z"));
        Assert.Equal(1, Emails.Asked);
    }

    [PostgresFact]
    public async Task WithoutAKeyNothingIsNoted()
    {
        await AddAsync(Ona, "Europe/Vilnius", "2026-12-27", "2026-12-28");
        Emails.CanSend = false;
        Assert.Equal(0, await RunAsync());

        Emails.CanSend = true;
        Assert.Equal(1, await RunAsync());
    }

    private Task<RememberedLearner> AddAsync(ProvenIdentity person, string? zone, params string[] days) =>
        AddAsync(person, new EmailChoices(true, false, false, zone), days);

    /// <summary>At 19:00 on 29 December in Vilnius.</summary>
    private Task<int> RunAsync() => RunAsync("2026-12-29T17:00Z");
}
