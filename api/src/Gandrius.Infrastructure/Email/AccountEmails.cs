using System.Globalization;
using Gandrius.Application.Accounts;

namespace Gandrius.Infrastructure.Email;

internal sealed class AccountEmails(IEmailSender sender) : IAccountEmails
{
    public bool CanSend => sender.CanSend;

    public Task<bool> SendCodeAsync(EmailAddress address, string digits, CancellationToken cancellationToken) =>
        sender.SendAsync(address, "SignInCode", new Dictionary<string, string> { ["code"] = digits }, cancellationToken);

    public async Task SendDeletedAsync(IReadOnlyList<EmailAddress> addresses, DateTimeOffset at, string where)
    {
        var values = new Dictionary<string, string>
        {
            ["when"] = at.UtcDateTime.ToString("d MMM yyyy, HH:mm 'UTC'", CultureInfo.InvariantCulture),
            ["where"] = where,
        };
        await Task.WhenAll(addresses.Select(
            address => sender.SendAsync(address, "AccountDeleted", values, CancellationToken.None)));
    }
}
