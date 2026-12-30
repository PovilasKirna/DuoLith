using System.Globalization;
using Gandrius.Application.Accounts;
using Gandrius.Application.Reminders;

namespace Gandrius.Infrastructure.Email;

internal sealed class AccountEmails(IEmailSender sender) : IAccountEmails
{
    /// <summary>Its codes are counted when they're used, too.</summary>
    public const string SignInCode = "SignInCode";

    public bool CanSend => sender.CanSend;

    public async Task<bool> SendCodeAsync(EmailAddress address, string digits, CancellationToken cancellationToken)
    {
        var values = new Dictionary<string, string> { ["code"] = digits };
        var answer = await sender.SendAsync(address, SignInCode, values, unsubscribe: null, cancellationToken);
        return answer.Outcome is EmailOutcome.Sent;
    }

    public Task SendWelcomeAsync(EmailAddress address, CancellationToken cancellationToken) =>
        sender.SendAsync(address, "Welcome", new Dictionary<string, string>(), unsubscribe: null, cancellationToken);

    public Task SendDeletedAsync(IReadOnlyList<EmailAddress> addresses, DateTimeOffset at, string where) =>
        SendToAllAsync(addresses, "AccountDeleted", new() { ["when"] = InWords(at), ["where"] = where });

    public Task SendWayAddedAsync(IReadOnlyList<EmailAddress> addresses, string way, DateTimeOffset at, string where) =>
        SendToAllAsync(addresses, "NewSignInWay", new() { ["way"] = way, ["when"] = InWords(at), ["where"] = where });

    public Task SendPasskeyAddedAsync(IReadOnlyList<EmailAddress> addresses, DateTimeOffset at, string where) =>
        SendToAllAsync(addresses, "NewPasskey", new() { ["when"] = InWords(at), ["where"] = where });

    public Task SendTwoStepOffAsync(IReadOnlyList<EmailAddress> addresses, DateTimeOffset at, string where) =>
        SendToAllAsync(addresses, "TwoStepOff", new() { ["when"] = InWords(at), ["where"] = where });

    public Task SendRecoveryCodeUsedAsync(IReadOnlyList<EmailAddress> addresses, int left, DateTimeOffset at, string where)
    {
        var count = left switch
        {
            0 => "No recovery codes",
            1 => "1 recovery code",
            _ => string.Create(CultureInfo.InvariantCulture, $"{left} recovery codes"),
        };
        return SendToAllAsync(
            addresses, "RecoveryCodeUsed", new() { ["left"] = count, ["when"] = InWords(at), ["where"] = where });
    }

    private async Task SendToAllAsync(
        IReadOnlyList<EmailAddress> addresses, string template, Dictionary<string, string> values) =>
        await Task.WhenAll(addresses.Select(
            address => sender.SendAsync(address, template, values, unsubscribe: null, CancellationToken.None)));

    private static string InWords(DateTimeOffset at) =>
        at.UtcDateTime.ToString("d MMM yyyy, HH:mm 'UTC'", CultureInfo.InvariantCulture);
}
