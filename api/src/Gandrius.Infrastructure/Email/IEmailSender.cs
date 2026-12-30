using Gandrius.Application.Accounts;
using Gandrius.Application.Reminders;

namespace Gandrius.Infrastructure.Email;

internal interface IEmailSender
{
    /// <summary>For links. It's always the live site, like the links and pictures in the templates.</summary>
    const string Site = "https://gandrius.povilaskirna.com";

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
