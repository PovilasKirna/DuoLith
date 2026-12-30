using Gandrius.Application.Accounts;

namespace Gandrius.Infrastructure.Email;

internal sealed class AccountEmails(IEmailSender sender) : IAccountEmails
{
    public bool CanSend => sender.CanSend;

    public Task<bool> SendCodeAsync(EmailAddress address, string digits, CancellationToken cancellationToken) =>
        sender.SendAsync(address, "SignInCode", new Dictionary<string, string> { ["code"] = digits }, cancellationToken);
}
