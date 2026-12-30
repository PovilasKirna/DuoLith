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
        // Two people with an account, who have no guest key any more.
        await Database.ExecuteAsync(
            """
            INSERT INTO progress.learners (id, stamp, created_at, last_seen_at, revision, event_count, hearts, daily_goal,
                sound_effects, haptics)
            SELECT gen_random_uuid(), gen_random_uuid(), now(), now(), 0, 0, 5, 20, true, true FROM generate_series(1, 2)
            """);

        // One of them has the import of a guest who joined, next to their own.
        await Database.ExecuteAsync(
            """
            INSERT INTO progress.imports (learner_id, import_id, progress, imported_at, guest_id)
            SELECT (SELECT id FROM progress.learners LIMIT 1), gen_random_uuid(), '{}', now(), guest_id
            FROM (VALUES (null), (gen_random_uuid())) AS guests (guest_id)
            """);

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
