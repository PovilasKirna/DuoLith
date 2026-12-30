using System.Buffers.Text;
using System.Globalization;
using Gandrius.Application.Accounts;
using Gandrius.Application.Reminders;

namespace Gandrius.Infrastructure.Email;

internal sealed class ReminderEmails(IEmailSender sender) : IReminderEmails
{
    /// <summary>The live site, like every other link and picture in the emails.</summary>
    private const string Site = "https://gandrius.povilaskirna.com";

    public bool CanSend => sender.CanSend;

    public Task<EmailAnswer> SendStreakAsync(
        EmailAddress address, int days, byte[] offKey, CancellationToken cancellationToken) =>
        SendAsync(
            address,
            "StreakEnds",
            new() { ["days"] = days.ToString(CultureInfo.InvariantCulture) },
            EmailKind.StreakReminder,
            offKey,
            cancellationToken);

    /// <summary>The link in the text opens a page with a button. Mail services switch it off themselves, at the API.</summary>
    private Task<EmailAnswer> SendAsync(
        EmailAddress address,
        string template,
        Dictionary<string, string> values,
        EmailKind kind,
        byte[] offKey,
        CancellationToken cancellationToken)
    {
        var off = $"emails/off/{Base64Url.EncodeToString(offKey)}/{EmailKindName.Of(kind)}";
        values["switchOff"] = $"{Site}/{off}";
        return sender.SendAsync(address, template, values, $"{Site}/api/{off}", cancellationToken);
    }
}
