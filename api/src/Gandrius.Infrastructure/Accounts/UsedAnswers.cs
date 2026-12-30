using System.Security.Cryptography;
using System.Text;
using Gandrius.Infrastructure.Database;
using Microsoft.EntityFrameworkCore;

namespace Gandrius.Infrastructure.Accounts;

/// <summary>Remembers answers until they wouldn't be right any more.</summary>
internal sealed class UsedAnswers(GandriusDbContext database)
{
    /// <summary>A question about a passkey ends after 10 minutes, and a code from an app after a few.</summary>
    private static readonly TimeSpan Longest = TimeSpan.FromMinutes(10);

    /// <param name="answer">Something that is different for each question, or for each account and code.</param>
    /// <returns>False when it was used before.</returns>
    public async Task<bool> UseUpAsync(string answer, DateTimeOffset now, CancellationToken cancellationToken)
    {
        now = now.ToUniversalTime();
        var ended = now - Longest;
        await database.UsedAnswers.Where(used => used.UsedAt < ended).ExecuteDeleteAsync(cancellationToken);
        var hash = SHA256.HashData(Encoding.UTF8.GetBytes(answer));
        return await database.Database.ExecuteSqlAsync(
            $"INSERT INTO accounts.used_passkey_questions (hash, used_at) VALUES ({hash}, {now}) ON CONFLICT DO NOTHING",
            cancellationToken) > 0;
    }
}
