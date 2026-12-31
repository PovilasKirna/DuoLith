using System.Globalization;
using Gandrius.Application.Accounts;

namespace Gandrius.Infrastructure.Email;

/// <summary>What the emails about accounts and about roles have in common.</summary>
internal static class Notices
{
    /// <summary>The same email to each of them. Nobody sees the other addresses.</summary>
    public static async Task SendToAllAsync(
        this IEmailSender sender,
        IReadOnlyList<EmailAddress> addresses,
        string template,
        Dictionary<string, string> values) =>
        await Task.WhenAll(addresses.Select(
            address => sender.SendAsync(address, template, values, unsubscribe: null, CancellationToken.None)));

    /// <summary>With the time zone, because nobody here knows the reader's.</summary>
    public static string InWords(this DateTimeOffset at) =>
        at.UtcDateTime.ToString("d MMM yyyy, HH:mm 'UTC'", CultureInfo.InvariantCulture);
}
