using Gandrius.Application.Progress;
using Gandrius.Application.Reminders;
using Gandrius.Tests.Support;

namespace Gandrius.Infrastructure.Tests.Reminders;

public sealed class BeenAwayTests : ReminderTest
{
    private static readonly EmailChoices InVilnius = new(false, false, true, "Europe/Vilnius");

    [PostgresTheory]
    [InlineData("2026-12-24T16:00Z", 0)] // 13 days later
    [InlineData("2026-12-25T14:59Z", 0)] // 14 days later at 16:59 in Vilnius
    [InlineData("2026-12-25T15:00Z", 1)]
    [InlineData("2026-12-25T17:59Z", 1)]
    [InlineData("2026-12-25T18:00Z", 0)] // 20:00
    [InlineData("2026-12-27T16:00Z", 1)] // 16 days later
    [InlineData("2026-12-28T16:00Z", 0)]
    public async Task GoesOutAfterTwoWeeks(string now, int expected)
    {
        var ona = await AddAsync(Ona, InVilnius, "2026-12-01", "2026-12-11");
        await KnowAsync(ona, "w-kava", 1);
        Assert.Equal(expected, await RunAsync(now));
    }

    [PostgresFact]
    public async Task GoesOutOnceForEachBreak()
    {
        var ona = await AddAsync(Ona, InVilnius, "2026-12-11");
        await KnowAsync(ona, "w-kava", 1);

        Assert.Equal(1, await RunAsync("2026-12-25T16:00Z"));
        Assert.Equal(0, await RunAsync("2026-12-25T17:00Z"));
        Assert.Equal(0, await RunAsync("2026-12-26T16:00Z"));

        // They come back, and stop again.
        await Database.ExecuteAsync($"INSERT INTO progress.daily_xp VALUES ('{ona.Id}', '2026-12-28', 10)");
        Assert.Equal(1, await RunAsync("2027-01-11T16:00Z"));
    }

    [PostgresFact]
    public async Task ShowsTheLineTheyKnowBest()
    {
        var ona = await AddAsync(Ona, InVilnius, "2026-12-11");
        await KnowAsync(ona, "w-gone", 5); // Not in the course any more
        await KnowAsync(ona, "d-kava", 5); // A drill has no meaning without its gap
        await KnowAsync(ona, "w-kava", 3);
        await KnowAsync(ona, "p-skanu", 2);

        await RunAsync("2026-12-25T16:00Z");
        await Database.ExecuteAsync("DELETE FROM accounts.sent_emails; UPDATE progress.item_memory SET strength = 3");
        await RunAsync("2026-12-25T16:00Z");

        Assert.Equal(
            [
                ("ona@example.com", new AwayEmail("kava", "coffee")),

                // As well known as the word, but it says more.
                ("ona@example.com", new AwayEmail("Labai skanu!", "Very tasty!")),
            ],
            Emails.Sent);
    }

    [PostgresFact]
    public async Task WithoutALineTheyKnowThereIsNoEmail()
    {
        var ona = await AddAsync(Ona, InVilnius, "2026-12-11");
        await KnowAsync(ona, "w-kava", 0);
        Assert.Equal(0, await RunAsync("2026-12-25T16:00Z"));
    }

    [PostgresFact]
    public async Task SomeoneWhoNeverStartedGetsNone()
    {
        await AddAsync(Ona, InVilnius);
        Assert.Equal(0, await RunAsync("2026-12-25T16:00Z"));
    }

    private Task KnowAsync(RememberedLearner learner, string item, int strength) => Database.ExecuteAsync(
        $"INSERT INTO progress.item_memory VALUES ('{learner.Id}', '{item}', {strength}, '2026-12-12T12:00Z')");
}
