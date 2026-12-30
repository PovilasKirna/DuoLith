using Gandrius.Application.Accounts;
using Gandrius.Application.Reminders;
using Microsoft.Extensions.Logging;

namespace Gandrius.Infrastructure.Email;

/// <summary>For a developer's computer: writes emails to the log, so that signing in works without a key.</summary>
internal sealed partial class LoggedEmails(ILogger<LoggedEmails> logger) : IEmailSender
{
    public bool CanSend => true;

    public Task<EmailAnswer> SendAsync(
        EmailAddress address,
        string template,
        IReadOnlyDictionary<string, string> values,
        string? unsubscribe,
        CancellationToken cancellationToken)
    {
        var email = EmailTemplate.Load(template).Fill(values);
        LogEmail(address.Value, email.Subject, email.Text);
        return Task.FromResult(new EmailAnswer(EmailOutcome.Sent));
    }

    [LoggerMessage(LogLevel.Information, "An email to {To}: {Subject}\n{Text}")]
    private partial void LogEmail(string to, string subject, string text);
}
