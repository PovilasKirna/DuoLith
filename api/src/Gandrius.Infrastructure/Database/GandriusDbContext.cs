using Gandrius.Domain.Course;
using Gandrius.Infrastructure.Course;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Logging;

namespace Gandrius.Infrastructure.Database;

internal sealed class GandriusDbContext(DbContextOptions<GandriusDbContext> options) : DbContext(options)
{
    public DbSet<Level> Levels => Set<Level>();

    public DbSet<Topic> Topics => Set<Topic>();

    public DbSet<Line> Lines => Set<Line>();

    public DbSet<DraftLexicon> Lexicons => Set<DraftLexicon>();

    public DbSet<Release> Releases => Set<Release>();

    public DbSet<ReleaseActivation> Activations => Set<ReleaseActivation>();

    public DbSet<SetUpDeployment> SetUpDeployments => Set<SetUpDeployment>();

    public static void Configure(DbContextOptionsBuilder options, string? connection) =>
        options
            .UseNpgsql(connection, postgres => postgres.EnableRetryOnFailure(3, TimeSpan.FromSeconds(3), null))
            .UseSnakeCaseNamingConvention()

            // Otherwise every query is in the log, which hides everything else.
            .ConfigureWarnings(events => events.Log((RelationalEventId.CommandExecuted, LogLevel.Debug)));

    /// <summary>
    /// Runs the work in one transaction, and again from the start when the connection drops. While it runs, no other work
    /// with the same lock does. The lock ends with the transaction, so it also holds behind a connection pooler.
    /// </summary>
    public Task<T> InLockedTransactionAsync<T>(
        long lockKey, Func<CancellationToken, Task<T>> work, CancellationToken cancellationToken) =>
        Database.CreateExecutionStrategy().ExecuteAsync(
            async cancellation =>
            {
                ChangeTracker.Clear();
                await using var transaction = await Database.BeginTransactionAsync(cancellation);
                await Database.ExecuteSqlAsync($"SELECT pg_advisory_xact_lock({lockKey})", cancellation);
                var result = await work(cancellation);
                await transaction.CommitAsync(cancellation);
                return result;
            },
            cancellationToken);

    protected override void OnModelCreating(ModelBuilder modelBuilder) =>
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(GandriusDbContext).Assembly);
}
