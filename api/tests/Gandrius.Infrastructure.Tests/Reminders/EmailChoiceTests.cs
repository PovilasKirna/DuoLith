using Gandrius.Application.Accounts;
using Gandrius.Application.Progress;
using Gandrius.Application.Reminders;
using Gandrius.Infrastructure.Tests.Accounts;
using Gandrius.Tests.Support;

namespace Gandrius.Infrastructure.Tests.Reminders;

public sealed class EmailChoiceTests : AccountTest
{
    private static readonly EmailChoices StreakOnly = new(true, false, false, "Europe/Vilnius");

    [PostgresFact]
    public async Task ANewAccountGetsNoEmails()
    {
        var ona = await SignInAsync(Ona, guest: null);
        Assert.Equal(EmailChoices.AllOff, await FindAsync(ona.Id));

        Assert.True(await SaveAsync(ona, EmailChoices.AllOff));
        Assert.Equal(0, await CountAsync("email_choices"));
    }

    [PostgresFact]
    public async Task ChoicesBelongToOneAccount()
    {
        var (ona, jonas) = (await SignInAsync(Ona, guest: null), await SignInAsync(Jonas, guest: null));
        Assert.True(await SaveAsync(ona, StreakOnly));
        Assert.True(await SaveAsync(jonas, new EmailChoices(false, true, true, "America/New_York")));

        Assert.Equal(StreakOnly, await FindAsync(ona.Id));
        Assert.Equal(new EmailChoices(false, true, true, "America/New_York"), await FindAsync(jonas.Id));
    }

    [PostgresFact]
    public async Task AGuestHasNoChoices()
    {
        var guest = await FindLearnerAsync();
        Assert.False(await SaveAsync(await RememberAsync(guest), StreakOnly));
        Assert.Equal(EmailChoices.AllOff, await FindAsync(guest));
    }

    [PostgresFact]
    public async Task AnEmailThatIsOnKeepsTheTimeWhenItWasSwitchedOn()
    {
        var ona = await SignInAsync(Ona, guest: null);
        await SaveAsync(ona, StreakOnly);
        await SaveAsync(ona, new EmailChoices(true, true, false, "Asia/Tokyo"), Now.AddDays(1));

        Assert.Equal(Now.UtcDateTime, await ReadAsync<DateTime>("streak_reminder_since"));
        Assert.Equal(Now.AddDays(1).UtcDateTime, await ReadAsync<DateTime>("weekly_summary_since"));
        Assert.Equal("Asia/Tokyo", (await FindAsync(ona.Id)).TimeZone);
    }

    [PostgresFact]
    public async Task SwitchingEverythingOffForgetsTheTimeZoneButKeepsTheKeyOfOldLinks()
    {
        var ona = await SignInAsync(Ona, guest: null);
        await SaveAsync(ona, StreakOnly);
        var key = await ReadAsync<byte[]>("off_key");

        await SaveAsync(ona, StreakOnly with { StreakReminder = false });
        Assert.Equal(EmailChoices.AllOff, await FindAsync(ona.Id));

        await SaveAsync(ona, StreakOnly);
        Assert.Equal(key, await ReadAsync<byte[]>("off_key"));
    }

    [PostgresFact]
    public async Task ALinkSwitchesOffOneKindOrAllForOnePerson()
    {
        var all = new EmailChoices(true, true, true, "Europe/Vilnius");
        var (jonas, ona) = (await SignInAsync(Jonas, guest: null), await SignInAsync(Ona, guest: null));
        await SaveAsync(ona, all);
        var key = await ReadAsync<byte[]>("off_key");
        await SaveAsync(jonas, all);

        await SwitchOffAsync(key, EmailKind.StreakReminder);
        Assert.Equal(all with { StreakReminder = false }, await FindAsync(ona.Id));
        await SwitchOffAsync(key, EmailKind.WeeklySummary);
        Assert.Equal(all with { StreakReminder = false, WeeklySummary = false }, await FindAsync(ona.Id));

        // Without any, the time zone isn't needed.
        await SwitchOffAsync(key, EmailKind.BeenAway);
        Assert.Equal(EmailChoices.AllOff, await FindAsync(ona.Id));

        await SaveAsync(ona, all);
        await SwitchOffAsync(key, Enum.GetValues<EmailKind>());
        Assert.Equal(EmailChoices.AllOff, await FindAsync(ona.Id));
        Assert.Equal(all, await FindAsync(jonas.Id));
    }

    [PostgresFact]
    public async Task AnOldPageDoesNotSwitchBackOnWhatALinkSwitchedOff()
    {
        var ona = await SignInAsync(Ona, guest: null);
        await SaveAsync(ona, StreakOnly);
        await SwitchOffAsync(await ReadAsync<byte[]>("off_key"), EmailKind.StreakReminder);

        // The page still shows the streak reminder as on.
        await SaveAsync(ona, new EmailChange(null, WeeklySummary: true, null, "Europe/Vilnius"));
        Assert.Equal(new EmailChoices(false, true, false, "Europe/Vilnius"), await FindAsync(ona.Id));

        await SaveAsync(ona, new EmailChange(null, WeeklySummary: false, null, "Europe/Vilnius"));
        Assert.Equal(EmailChoices.AllOff, await FindAsync(ona.Id));
    }

    [PostgresFact]
    public async Task TwoFirstChoicesAtOnceBothWork()
    {
        var ona = await SignInAsync(Ona, guest: null);
        var saved = await Task.WhenAll(Enumerable.Range(0, 6).Select(_ => SaveAsync(ona, StreakOnly)));

        Assert.All(saved, Assert.True);
        Assert.Equal(1, await CountAsync("email_choices"));
    }

    [PostgresFact]
    public async Task ALinkAndASaveAtOnceLeaveATimeZoneOnlyWhenAnEmailIsOn()
    {
        var ona = await SignInAsync(Ona, guest: null);
        await SaveAsync(ona, StreakOnly);
        var key = await ReadAsync<byte[]>("off_key");
        for (var round = 0; round < 40; round++)
        {
            await SaveAsync(ona, StreakOnly);
            await Task.WhenAll(
                SaveAsync(ona, StreakOnly with { TimeZone = "America/New_York" }),
                SwitchOffAsync(key, EmailKind.StreakReminder));

            var saved = await FindAsync(ona.Id);
            Assert.Equal(saved.IsAnyOn, saved.TimeZone is not null);
        }
    }

    [PostgresFact]
    public async Task ARequestFromBeforeTheAccountWasDeletedSavesNothing()
    {
        var before = await SignInAsync(Ona, guest: null);
        await RunAsync<IAccountStore>(accounts => accounts.DeleteAsync(before, Now, default));
        Assert.False(await SaveAsync(before, StreakOnly));

        var back = await SignInAsync(Ona, guest: null);
        Assert.False(await SaveAsync(before, StreakOnly));
        Assert.Equal(EmailChoices.AllOff, await FindAsync(back.Id));
    }

    [PostgresFact]
    public async Task ADeletedAccountComesBackWithItsChoicesAndAnErasedOneLeavesNothing()
    {
        var ona = await SignInAsync(Ona, guest: null);
        await SaveAsync(ona, StreakOnly);
        await Database.ExecuteAsync(
            "INSERT INTO accounts.sent_emails (user_id, kind, day, noted_at) "
            + "SELECT id, 'StreakReminder', '2026-12-30', now() FROM accounts.users");

        await Database.ExecuteAsync("UPDATE progress.learners SET deleted_at = now()");
        await SignInAsync(Ona, guest: null);
        Assert.Equal(StreakOnly, await FindAsync(ona.Id));

        Assert.True((await EraseAsync(ona.Id)).IsErased);
        Assert.Equal(0, await CountAsync("email_choices"));
        Assert.Equal(0, await CountAsync("sent_emails"));
    }

    private Task<EmailChoices> FindAsync(Guid learner) =>
        RunAsync<IEmailChoiceStore, EmailChoices>(emails => emails.FindAsync(learner, default));

    private Task<bool> SaveAsync(RememberedLearner learner, EmailChoices choices, DateTimeOffset? at = null) =>
        SaveAsync(learner, ReminderTest.ChangeTo(choices), at);

    private Task<bool> SaveAsync(RememberedLearner learner, EmailChange change, DateTimeOffset? at = null) =>
        RunAsync<IEmailChoiceStore, bool>(emails => emails.SaveAsync(learner, change, at ?? Now, default));

    private Task SwitchOffAsync(byte[] key, params EmailKind[] kinds) =>
        RunAsync<IEmailChoiceStore>(emails => emails.SwitchOffAsync(key, kinds, default));

    private Task<long> CountAsync(string table) => Database.QueryAsync<long>($"SELECT count(*) FROM accounts.{table}");

    private Task<T> ReadAsync<T>(string column) => Database.QueryAsync<T>($"SELECT {column} FROM accounts.email_choices");
}
