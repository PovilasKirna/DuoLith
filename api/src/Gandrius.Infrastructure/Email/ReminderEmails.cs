using System.Buffers.Text;
using System.Globalization;
using Gandrius.Application.Accounts;
using Gandrius.Application.Reminders;

namespace Gandrius.Infrastructure.Email;

internal sealed class ReminderEmails(IEmailSender sender) : IReminderEmails
{
    /// <summary>The live site, like every other link and picture in the emails.</summary>
    private const string Site = "https://gandrius.povilaskirna.com";

    private static readonly CultureInfo English = CultureInfo.InvariantCulture;

    public bool CanSend => sender.CanSend;

    /// <summary>The link in the text opens a page with a button. Mail services switch it off themselves, at the API.</summary>
    public Task<EmailAnswer> SendAsync(
        EmailAddress address, ReminderEmail email, byte[] offKey, CancellationToken cancellationToken)
    {
        var (template, kind, values) = Read(email);
        var off = $"emails/off/{Base64Url.EncodeToString(offKey)}/{EmailKindName.Of(kind)}";
        values["switchOff"] = $"{Site}/{off}";
        return sender.SendAsync(address, template, values, $"{Site}/api/{off}", cancellationToken);
    }

    private static (string Template, EmailKind Kind, Dictionary<string, string> Values) Read(ReminderEmail email) =>
        email switch
        {
            StreakEmail streak => (
                "StreakEnds", EmailKind.StreakReminder, new() { ["days"] = streak.Days.ToString(English) }),
            WeekEmail week => ("WeeklySummary", EmailKind.WeeklySummary, Read(week)),
            AwayEmail away => (
                "BeenAway",
                EmailKind.BeenAway,
                new() { ["lithuanian"] = away.Lithuanian, ["english"] = away.Translation }),
            _ => throw new ArgumentException($"There's no template for {email.GetType().Name}", nameof(email)),
        };

    private static Dictionary<string, string> Read(WeekEmail week)
    {
        var values = new Dictionary<string, string>
        {
            ["dates"] = DatesOf(week.Monday, week.Monday.AddDays(6)),
            ["days"] = week.Done.Count(isDone => isDone).ToString(English),
            ["xp"] = week.Xp.ToString("N0", English),
            ["newLines"] = week.NewLines.ToString("N0", English),
            ["ready"] = week.ReadyLines switch
            {
                0 => "no lines",
                1 => "1 line",
                var many => $"{many.ToString("N0", English)} lines",
            },
        };
        foreach (var (day, isDone) in week.Done.Index())
        {
            // Such as "monday". The picture is called day-done or day-missed.
            var name = week.Monday.AddDays(day).ToString("dddd", English).ToLowerInvariant();
            values[name] = isDone ? "done" : "missed";
        }

        return values;
    }

    /// <summary>"21 to 27 December", or "28 December to 3 January".</summary>
    private static string DatesOf(DateOnly first, DateOnly last) =>
        $"{first.ToString(first.Month == last.Month ? "%d" : "d MMMM", English)} to {last.ToString("d MMMM", English)}";
}
