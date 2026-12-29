using Microsoft.EntityFrameworkCore;

namespace Gandrius.Infrastructure.Database;

/// <summary>Brings the database up to date. Run by command, never when the API starts.</summary>
public sealed class DatabaseMigrator
{
    private readonly GandriusDbContext _database;

    internal DatabaseMigrator(GandriusDbContext database) => _database = database;

    public Task MigrateAsync(CancellationToken cancellationToken) => _database.Database.MigrateAsync(cancellationToken);
}
