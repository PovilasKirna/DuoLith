using Gandrius.Application.Accounts;

namespace Gandrius.Infrastructure.Email;

internal interface IEmailSender
{
    bool CanSend { get; }

    /// <param name="template">The name of its folder in Templates.</param>
    /// <returns>False when it couldn't be sent. The reason is in the log.</returns>
    Task<bool> SendAsync(
        EmailAddress address,
        string template,
        IReadOnlyDictionary<string, string> values,
        CancellationToken cancellationToken);
}
