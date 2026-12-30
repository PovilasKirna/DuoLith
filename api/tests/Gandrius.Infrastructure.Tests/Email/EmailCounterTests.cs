using Gandrius.Application.Emails;
using Gandrius.Application.Reminders;
using Gandrius.Infrastructure.Tests.Reminders;
using Gandrius.Tests.Support;

namespace Gandrius.Infrastructure.Tests.Email;

public sealed class EmailCounterTests : ReminderTest
{
    [PostgresFact]
    public async Task EachWeekShowsHowEveryEmailDid()
    {
        // Two get a reminder on the same evening, and one of them does a lesson after it.
        var streaks = new EmailChoices(true, false, false, "Europe/Vilnius");
        var ona = await AddAsync(Ona, streaks, "2026-12-28");
        var jonas = await AddAsync(Jonas, streaks, "2026-12-28");
        await SaveAsync(ona.Id, Finished("maistas-1", At("2026-12-29T18:00+02:00")));
        await SaveAsync(jonas.Id, Finished("maistas-1", At("2026-12-29T18:00+02:00")));
        Assert.Equal(2, await RunAsync("2026-12-30T19:05+02:00"));
        Clock.Time = At("2026-12-31T19:30+02:00");
        await SaveAsync(ona.Id, Finished("maistas-2", At("2026-12-30T19:30+02:00")));
        await SaveAsync(jonas.Id, Finished("maistas-2", At("2026-12-31T19:06+02:00")));

        await CountAsync("StreakEnds", EmailEvent.Sent, times: 2);
        await CountAsync("StreakEnds", EmailEvent.Button);
        await CountAsync("StreakEnds", EmailEvent.Footer);
        await CountAsync("SignInCode", EmailEvent.NotSent);
        Clock.Time = At("2027-01-04T00:30Z");
        await CountAsync("SignInCode", EmailEvent.Sent, times: 3);
        await CountAsync("SignInCode", EmailEvent.CodeUsed, times: 2);

        Assert.Equal(
            """
            2026-12-28 SignInCode: 0 sent, 1 not, 0 button, 0 footer, 0 used
            2026-12-28 StreakEnds: 2 sent, 0 not, 1 button (50%), 1 footer, 0 used, 1 practised (50%)
            2027-01-04 SignInCode: 3 sent, 0 not, 0 button (0%), 0 footer, 2 used
            """,
            await Database.QueryAsync<string>(
                """
                SELECT string_agg(
                    week || ' ' || email || ': ' || sent || ' sent, ' || not_sent || ' not, ' || button || ' button'
                        || coalesce(' (' || percent_button || '%)', '') || ', ' || footer || ' footer, ' || codes_used || ' used'
                        || coalesce(', ' || practised || ' practised (' || percent_practised || '%)', ''),
                    E'\n' ORDER BY week, email COLLATE "C")
                FROM insights.emails
                """),
            ignoreLineEndingDifferences: true);
    }

    [PostgresFact]
    public async Task ManyAtOnceAreAllCounted()
    {
        await Task.WhenAll(Enumerable.Range(0, 20).Select(_ => CountAsync("Welcome", EmailEvent.Sent)));
        Assert.Equal(20, await Database.QueryAsync<int>("SELECT times FROM accounts.email_counts"));
    }

    [PostgresFact]
    public async Task WhenItCannotCountNobodyNotices()
    {
        await Database.ExecuteAsync("DROP TABLE accounts.email_counts CASCADE");
        await CountAsync("Welcome", EmailEvent.Sent);
    }

    private async Task CountAsync(string email, EmailEvent what, int times = 1)
    {
        for (var time = 0; time < times; time++)
        {
            await RunAsync<IEmailCounter>(counter => counter.CountAsync(email, what));
        }
    }
}
