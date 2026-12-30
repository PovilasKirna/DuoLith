using Gandrius.Application.Accounts;
using Gandrius.Application.Reminders;

namespace Gandrius.Infrastructure.Email;

internal interface IEmailSender
{
    bool CanSend { get; }

    /// <param name="template">The name of its folder in Templates.</param>
    /// <param name="unsubscribe">
    /// Where a mail service can switch this kind off for the reader, with a POST. Null for emails that can't be switched off.
    /// </param>
    /// <returns>When it wasn't sent, the reason is in the log.</returns>
    Task<EmailAnswer> SendAsync(
        EmailAddress address,
        string template,
        IReadOnlyDictionary<string, string> values,
        string? unsubscribe,
        CancellationToken cancellationToken);
}
