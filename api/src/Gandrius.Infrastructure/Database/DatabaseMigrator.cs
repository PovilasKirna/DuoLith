using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;

namespace Gandrius.Infrastructure.Database;

/// <summary>Brings the database up to date. Containers that start together take turns.</summary>
public sealed class DatabaseMigrator
{
    private const long MigrationLock = 7301;

    private readonly GandriusDbContext _database;

    internal DatabaseMigrator(GandriusDbContext database) => _database = database;

    /// <remarks>
    /// EF Core has a lock too, but it's on the table that lists the migrations, and two containers can still collide
    /// while creating that table. This one is held by a second connection, because migrations need their own transactions.
    /// </remarks>
    public async Task MigrateAsync(CancellationToken cancellationToken)
    {
        await using var keeper = new GandriusDbContext(_database.GetService<DbContextOptions<GandriusDbContext>>());
        await keeper.InLockedTransactionAsync(
            MigrationLock,
            async cancellation =>
            {
                await _database.Database.MigrateAsync(cancellation);
                return true;
            },
            cancellationToken);
    }
}
