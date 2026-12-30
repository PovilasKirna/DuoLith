using Gandrius.Application.Emails;
using Gandrius.Infrastructure.Database;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace Gandrius.Infrastructure.Email;

internal sealed partial class EmailCounter(
    IServiceScopeFactory scopes, TimeProvider clock, ILogger<EmailCounter> logger) : IEmailCounter
{
    /// <summary>Someone can be waiting for the email.</summary>
    private static readonly TimeSpan Limit = TimeSpan.FromSeconds(2);

    public bool Knows(string email) => EmailTemplate.Exists(email);

    public async Task CountAsync(string email, EmailEvent what)
    {
        using var timeout = new CancellationTokenSource(Limit);
        try
        {
            // A connection of its own, because several emails can go out at once.
            await using var scope = scopes.CreateAsyncScope();
            var database = scope.ServiceProvider.GetRequiredService<GandriusDbContext>();
            await database.Database.ExecuteSqlAsync(
                $"""
                INSERT INTO accounts.email_counts (email, what, day, times)
                VALUES ({email}, {what.ToString()}, {DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime)}, 1)
                ON CONFLICT (email, what, day) DO UPDATE SET times = email_counts.times + 1
                """,
                timeout.Token);
        }
        catch (Exception error)
        {
            LogNotCounted(error, email, what);
        }
    }

    [LoggerMessage(LogLevel.Warning, "Couldn't count {What} for the email {Email}")]
    private partial void LogNotCounted(Exception error, string email, EmailEvent what);
}
