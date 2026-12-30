using Gandrius.Application.Accounts;
using Gandrius.Application.Emails;
using Gandrius.Application.Reminders;

namespace Gandrius.Infrastructure.Email;

/// <summary>Every email goes through here, so a new one is counted without anyone thinking of it.</summary>
internal sealed class CountedEmails(IEmailSender sender, IEmailCounter counter) : IEmailSender
{
    public bool CanSend => sender.CanSend;

    public async Task<EmailAnswer> SendAsync(
        EmailAddress address,
        string template,
        IReadOnlyDictionary<string, string> values,
        string? unsubscribe,
        CancellationToken cancellationToken)
    {
        var outcome = EmailEvent.NotSent;
        try
        {
            var answer = await sender.SendAsync(address, template, values, unsubscribe, cancellationToken);
            if (answer.Outcome is EmailOutcome.Sent)
            {
                outcome = EmailEvent.Sent;
            }

            return answer;
        }
        finally
        {
            // When the time for the email is up, the count goes on by itself. Nobody waits longer because of a number.
            await counter.CountAsync(template, outcome).WaitAsync(cancellationToken)
                .ConfigureAwait(ConfigureAwaitOptions.SuppressThrowing);
        }
    }
}
