using Gandrius.Infrastructure.Database;
using Gandrius.Tests.Support;
using Microsoft.EntityFrameworkCore;

namespace Gandrius.Infrastructure.Tests.Database;

public sealed class MigrationTests : DatabaseTest
{
    [PostgresFact]
    public Task TheModelHasNoChangesWithoutAMigration() =>
        RunAsync<GandriusDbContext>(database =>
        {
            Assert.False(database.Database.HasPendingModelChanges());
            return Task.CompletedTask;
        });

    [PostgresFact]
    public async Task CanBeUndoneAndRepeated()
    {
        await RunAsync<GandriusDbContext>(database => database.Database.MigrateAsync("0"));
        Assert.Equal(0, await CountTablesAsync());

        await RunAsync<DatabaseMigrator>(migrator => migrator.MigrateAsync(default));
        await RunAsync<DatabaseMigrator>(migrator => migrator.MigrateAsync(default));
        Assert.Equal(22, await CountTablesAsync());
    }

    [PostgresFact]
    public async Task CanRunSeveralTimesAtOnceOnANewDatabase()
    {
        await Database.ExecuteAsync("DROP SCHEMA course, progress, hosting, accounts, insights CASCADE; DROP TABLE \"__EFMigrationsHistory\"");

        await Task.WhenAll(Enumerable.Range(0, 6).Select(_ =>
            RunAsync<DatabaseMigrator>(migrator => migrator.MigrateAsync(default))));

        Assert.Equal(22, await CountTablesAsync());
    }

    private Task<long> CountTablesAsync() =>
        Database.QueryAsync<long>(
            "SELECT count(*) FROM information_schema.tables WHERE table_schema IN ('course', 'progress', 'hosting', 'accounts')");
}
