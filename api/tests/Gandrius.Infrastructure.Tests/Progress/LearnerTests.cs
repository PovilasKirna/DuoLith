using Gandrius.Application.Progress;
using Gandrius.Domain.Progress;
using Gandrius.Tests.Support;
using Npgsql;

namespace Gandrius.Infrastructure.Tests.Progress;

public sealed class LearnerTests : ProgressTest
{
    [PostgresFact]
    public async Task ANewLearnerHasBlankProgressAndTheDefaultSettings()
    {
        var saved = await ReadAsync(await FindLearnerAsync());

        Assert.Equal(0, saved!.Revision);
        AssertSame(LearnerProgress.Blank, saved.Progress);
        Assert.Equal(new LearnerSettings(20, SoundEffects: true, Haptics: true, Start: null), saved.Settings);
    }

    [PostgresFact]
    public async Task AGuestKeyAlwaysLeadsToTheSameLearner()
    {
        var key = NewKey();

        var learners = await Task.WhenAll(Enumerable.Range(0, 8).Select(_ => FindLearnerAsync(key)));

        Assert.Single(learners.Distinct());
        Assert.Equal(learners[0], await FindLearnerAsync(key));
        Assert.NotEqual(learners[0], await FindLearnerAsync());
    }

    [PostgresFact]
    public async Task TheSlowerOfTwoFirstRequestsGetsTheLearnerOfTheFaster()
    {
        var key = NewKey();
        var faster = Guid.NewGuid();
        await using var source = NpgsqlDataSource.Create(Database.ConnectionString);
        await using var other = await source.OpenConnectionAsync();
        await using var transaction = await other.BeginTransactionAsync();
        await using var insert = new NpgsqlCommand(
            $"""
            INSERT INTO progress.learners (id, guest_key_hash, created_at, last_seen_at, revision, event_count, hearts,
                daily_goal, sound_effects, haptics)
            VALUES ('{faster}', '\x{Convert.ToHexStringLower(key.Hash)}', now(), now(), 0, 0, 5, 20, true, true)
            """,
            other);
        await insert.ExecuteNonQueryAsync();

        // It can't see the other learner yet, so it tries to add one, and waits because the key is taken.
        var slower = FindLearnerAsync(key);
        await Task.Delay(500);
        Assert.False(slower.IsCompleted);
        await transaction.CommitAsync();

        Assert.Equal(faster, await slower);
    }

    [PostgresFact]
    public async Task ReadsTheProgressOfThisLearnerOnly()
    {
        var (learner, other) = (await FindLearnerAsync(), await FindLearnerAsync());
        await FillAsync(learner);

        var saved = await ReadAsync(learner);
        Assert.Equal(3, saved!.Revision);
        Assert.Equal(new Hearts(2, new DateTimeOffset(2026, 12, 29, 19, 0, 0, TimeSpan.Zero)), saved.Progress.Hearts);
        Assert.Equal(2, saved.Progress.LessonsDone["raides-1"]);
        Assert.Equal(15, saved.Progress.XpOn(new DateOnly(2026, 12, 29)));
        Assert.Equal(
            new ItemMemory(1, new DateTimeOffset(2026, 12, 30, 17, 30, 0, TimeSpan.Zero)), saved.Progress.Items["w-kate"]);
        AssertSame(LearnerProgress.Blank, (await ReadAsync(other))!.Progress);
        Assert.Null(await ReadAsync(Guid.NewGuid()));
    }

    [PostgresFact]
    public async Task ALearnerWithAnythingSavedCannotBeRemoved()
    {
        foreach (var table in await ReadTablesAsync())
        {
            var learner = await FindLearnerAsync();
            await FillAsync(learner);
            await Database.ExecuteAsync($"DELETE FROM progress.{table} WHERE learner_id <> '{learner}'");
            foreach (var other in (await ReadTablesAsync()).Where(other => other != table))
            {
                await Database.ExecuteAsync($"DELETE FROM progress.{other}");
            }

            var error = await Assert.ThrowsAsync<PostgresException>(() =>
                Database.ExecuteAsync($"DELETE FROM progress.learners WHERE id = '{learner}'"));

            // Postgres 18 has a code of its own for this.
            Assert.True(
                error.SqlState is PostgresErrorCodes.ForeignKeyViolation or PostgresErrorCodes.RestrictViolation, error.SqlState);
            Assert.Equal(table, error.TableName);
        }
    }

    [PostgresFact]
    public async Task GuestsWhoStayedAwayForAYearAreOnlyMarkedAndComeBackWithEverything()
    {
        var key = NewKey();
        var (gone, stays) = (await FindLearnerAsync(key), await FindLearnerAsync());
        await SaveAsync(gone, Answered("w-kava"), Finished("maistas-1"));
        var before = await ReadAsync(gone);
        await NoteLastVisitAsync(gone, "2025-12-28 18:29Z");
        await NoteLastVisitAsync(stays, "2025-12-28 18:31Z");

        await RunAsync<CreateGuest, RememberedLearner?>(create => create.ExecuteAsync(NewKey(), default));

        Assert.Equal(gone, await ReadMarkedAsync());
        AssertSame(before!.Progress, (await ReadAsync(gone))!.Progress);

        // With the guest key, as after losing the cookie.
        Assert.Equal(gone, await FindLearnerAsync(key));
        AssertSame(before.Progress, (await SaveAsync(gone)).Progress);
        Assert.Equal(Guid.Empty, await ReadMarkedAsync());
    }

    [PostgresFact]
    public async Task OpeningTheAppTakesTheMarkAway()
    {
        var learner = await FindLearnerAsync();
        await NoteLastVisitAsync(learner, "2025-12-28 18:29Z");
        await RunAsync<CreateGuest, RememberedLearner?>(create => create.ExecuteAsync(NewKey(), default));
        Assert.Equal(learner, await ReadMarkedAsync());

        await RunAsync<ILearnerStore>(learners => learners.NoteVisitAsync(learner, Now, default));

        Assert.Equal(Guid.Empty, await ReadMarkedAsync());
    }

    private Task NoteLastVisitAsync(Guid learner, string at) =>
        Database.ExecuteAsync($"UPDATE progress.learners SET last_seen_at = '{at}' WHERE id = '{learner}'");

    /// <summary>The learner who is marked as deleted, or an empty id.</summary>
    private Task<Guid> ReadMarkedAsync() => Database.QueryAsync<Guid>(
        "SELECT coalesce((SELECT id FROM progress.learners WHERE deleted_at IS NOT NULL), '00000000-0000-0000-0000-000000000000')");

    /// <summary>Puts a row in every table.</summary>
    private Task FillAsync(Guid learner) => Database.ExecuteAsync(
        $"""
        UPDATE progress.learners SET revision = 3, hearts = 2, next_heart_at = '2026-12-29 19:00Z' WHERE id = '{learner}';
        INSERT INTO progress.answers VALUES ('{learner}', gen_random_uuid(), 0, 'w-kate', true, false, false, now());
        INSERT INTO progress.placement_answers
            VALUES ('{learner}', gen_random_uuid(), 3, 'w-kate', false, now(), 'typing', 'kate');
        INSERT INTO progress.finished_lessons
            VALUES ('{learner}', gen_random_uuid(), 1, 'raides-1', false, 1, 0, 15, now(), '2026-12-29');
        INSERT INTO progress.settings_changes VALUES ('{learner}', gen_random_uuid(), 2, 30, true, true, null, null, now());
        INSERT INTO progress.imports VALUES ('{learner}', gen_random_uuid(), '{"{}"}', now());
        INSERT INTO progress.lessons_done VALUES ('{learner}', 'raides-1', 2);
        INSERT INTO progress.daily_xp VALUES ('{learner}', '2026-12-29', 15);
        INSERT INTO progress.item_memory VALUES ('{learner}', 'w-kate', 1, '2026-12-30 17:30Z');
        """);

    /// <summary>Every table there is, so that a new one that isn't tied to a learner is noticed.</summary>
    private Task<string[]> ReadTablesAsync() => Database.QueryAsync<string[]>(
        """
        SELECT array_agg(table_name::text) FROM information_schema.tables
        WHERE table_schema = 'progress' AND table_name <> 'learners'
        """);
}
