using System.Buffers.Text;
using System.Data.Common;
using System.Security.Cryptography;
using Gandrius.Application.Course;
using Gandrius.Application.Progress;
using Gandrius.Domain.Progress;
using Gandrius.Infrastructure.Database;
using Gandrius.Tests.Support;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using ImportResult = Gandrius.Application.Progress.ImportResult;

namespace Gandrius.Infrastructure.Tests.Progress;

/// <summary>A database with a small live course, at a fixed time, and shorter ways to do what a browser does.</summary>
public abstract class ProgressTest : DatabaseTest
{
    protected static readonly DateTimeOffset Now = new(2026, 12, 29, 18, 30, 0, TimeSpan.Zero);
    protected static readonly DateOnly Today = new(2026, 12, 29);

    protected static readonly LearnerSettings ImportedSettings =
        new(30, SoundEffects: false, Haptics: true, new StartingPoint("family", 2));

    private protected DatabaseWatch Watch { get; } = new();

    public override async Task InitializeAsync()
    {
        await base.InitializeAsync();
        await RunAsync<ICourseDraftStore>(drafts => drafts.ReplaceAsync(SmallCourse.Create(), default));
        await RunAsync<ReleaseCourse>(release => release.ExecuteAsync(default));
    }

    protected override void ConfigureServices(IServiceCollection services) => services
        .AddLogging()
        .AddEmails(orToLog: false) // Without a key, so it sends nothing
        .AddSingleton<TimeProvider>(new StoppedClock())
        .ConfigureDbContext<GandriusDbContext>(options => options.AddInterceptors(Watch));

    protected static GuestKey NewKey()
    {
        Assert.True(GuestKey.TryRead(Base64Url.EncodeToString(RandomNumberGenerator.GetBytes(32)), out var key));
        return key;
    }

    protected Task<Guid> FindLearnerAsync(GuestKey? key = null) =>
        RunAsync<ILearnerStore, Guid>(async learners =>
        {
            key ??= NewKey();
            return (await learners.FindAsync(key, default) ?? await learners.CreateAsync(key, Now, default))!.Id;
        });

    protected Task<SavedProgress?> ReadAsync(Guid learner) =>
        RunAsync<ILearnerStore, SavedProgress?>(learners => learners.FindProgressAsync(learner, default));

    private const string BlankImport =
        """
        {
            "progress": { "lessonsDone": {}, "xpByDay": {}, "hearts": { "count": 5 }, "items": {} },
            "settings": { "dailyGoal": 20, "soundEffects": true, "haptics": true }
        }
        """;

    /// <summary>Puts a row in every table.</summary>
    protected Task FillAsync(Guid learner) => Database.ExecuteAsync(
        $"""
        UPDATE progress.learners SET revision = 3, hearts = 2, next_heart_at = '2026-12-29 19:00Z' WHERE id = '{learner}';
        INSERT INTO progress.answers VALUES ('{learner}', gen_random_uuid(), 0, 'w-kate', true, false, false, now());
        INSERT INTO progress.placement_answers
            VALUES ('{learner}', gen_random_uuid(), 3, 'w-kate', false, now(), 'typing', 'kate');
        INSERT INTO progress.finished_lessons
            VALUES ('{learner}', gen_random_uuid(), 1, 'raides-1', false, 1, 0, 15, now(), '2026-12-29');
        INSERT INTO progress.known_changes VALUES ('{learner}', gen_random_uuid(), 4, 'w-kate', true, now());
        INSERT INTO progress.settings_changes VALUES ('{learner}', gen_random_uuid(), 2, 30, true, true, null, null, now());
        INSERT INTO progress.imports VALUES ('{learner}', gen_random_uuid(), '{BlankImport}', now());
        INSERT INTO progress.lessons_done VALUES ('{learner}', 'raides-1', 2);
        INSERT INTO progress.step_parts VALUES ('{learner}', 'raides-2', 1);
        INSERT INTO progress.daily_xp VALUES ('{learner}', '2026-12-29', 15);
        INSERT INTO progress.item_memory VALUES ('{learner}', 'w-kate', 1, '2026-12-30 17:30Z');
        """);

    /// <summary>
    /// Every table there is, so that a new one that isn't tied to a learner is noticed. Reports aren't on purpose.
    /// </summary>
    protected Task<string[]> ReadTablesAsync() => Database.QueryAsync<string[]>(
        """
        SELECT array_agg(table_name::text) FROM information_schema.tables
        WHERE table_schema = 'progress' AND table_name NOT IN ('learners', 'reports')
        """);

    /// <summary>What a cookie made at this moment says.</summary>
    protected async Task<RememberedLearner> RememberAsync(Guid learner) => new(learner, await Database.QueryAsync<Guid>(
        $"SELECT coalesce((SELECT stamp FROM progress.learners WHERE id = '{learner}'), '{Guid.Empty}')"));

    protected async Task<SavedProgress?> SendAsync(Guid learner, params ProgressEvent[] events) =>
        await SendAsync(await RememberAsync(learner), events);

    protected Task<SavedProgress?> SendAsync(RememberedLearner learner, params ProgressEvent[] events)
    {
        Assert.True(CheckedEvents.TryCheck(events, out var checkedEvents, out var problem), problem);
        return RunAsync<SaveEvents, SavedProgress?>(save => save.ExecuteAsync(learner, checkedEvents, default));
    }

    protected async Task<SavedProgress> SaveAsync(Guid learner, params ProgressEvent[] events)
    {
        var saved = await SendAsync(learner, events);
        Assert.NotNull(saved);
        return saved;
    }

    protected static ItemAnswered Answered(string item, bool isRight = true, DateTimeOffset? at = null) =>
        new(Guid.NewGuid(), new Answer(item, isRight, IsPractice: false, IsRepeat: false, at ?? Now));

    protected static KnownChanged Known(string item, bool isKnown = true, DateTimeOffset? at = null) =>
        new(Guid.NewGuid(), new KnownChange(item, isKnown, at ?? Now));

    protected static LessonFinished Finished(string lesson, DateTimeOffset? at = null, DateOnly? day = null) => new(
        Guid.NewGuid(),
        new FinishedLesson(
            lesson, IsPractice: false, Mistakes: 1, at ?? Now, day ?? DateOnly.FromDateTime((at ?? Now).UtcDateTime)));

    protected static LessonFinished Finished(
        string step, int part, int parts, bool isHard = false, int mistakes = 1, DateTimeOffset? at = null)
    {
        var finished = Finished(step, at);
        return finished with
        {
            Lesson = finished.Lesson with { Part = part, Parts = parts, IsHard = isHard, Mistakes = mistakes },
        };
    }

    protected static SettingsChanged Changed(LearnerSettings settings, DateTimeOffset? at = null) =>
        new(Guid.NewGuid(), settings, at ?? Now);

    protected async Task<ImportResult> ImportAsync(
        Guid learner, LearnerProgress progress, Guid? id = null, DateTimeOffset? at = null)
    {
        var import = Check(progress, id ?? Guid.NewGuid());
        var remembered = await RememberAsync(learner);
        var result = await RunAsync<ILearnerStore, ImportResult?>(learners =>
            learners.ImportAsync(remembered, import, at ?? Now, default));
        Assert.NotNull(result);
        return result;
    }

    protected static CheckedImport Check(LearnerProgress progress, Guid id)
    {
        Assert.True(CheckedImport.TryCheck(id, progress, ImportedSettings, out var import, out var problem), problem);
        return import;
    }

    /// <summary>A few weeks of learning, up to now.</summary>
    protected static IEnumerable<ProgressEvent> RandomEvents(Random random, int count)
    {
        string[] lessons = ["maistas-1", "maistas-p1", "maistas-2", "maistas-r", "gone-1", "gone-2", "gone-r"];
        var at = Now.AddMinutes(-60 * count);
        for (var i = 0; i < count; i++)
        {
            at = at.AddMilliseconds(random.Next(1, 60 * 60_000));
            var isPractice = random.Next(4) == 0;
            int? part = isPractice || random.Next(3) == 0 ? null : random.Next(1, 4); // Some are from an older browser.
            yield return random.Next(10) switch
            {
                0 or 1 => new LessonFinished(Guid.NewGuid(), new FinishedLesson(
                    isPractice ? "practice" : random.GetItems(lessons, 1)[0],
                    isPractice,
                    random.Next(3),
                    at,
                    DateOnly.FromDateTime(at.UtcDateTime.AddHours(2)),
                    part,
                    part is null ? null : 3,
                    IsHard: part == 3 && random.Next(2) == 0)),
                2 => Known($"w-{random.Next(40)}", isKnown: random.Next(4) > 0, at),
                _ => new ItemAnswered(Guid.NewGuid(), new Answer(
                    $"w-{random.Next(40)}", random.Next(3) > 0, isPractice, random.Next(5) == 0, at)),
            };
        }
    }

    // Records compare dictionaries by reference, so each part is compared by itself.
    protected static void AssertSame(LearnerProgress expected, LearnerProgress actual)
    {
        Assert.Equal(expected.LessonsDone, actual.LessonsDone);
        Assert.Equal(expected.XpByDay, actual.XpByDay);
        Assert.Equal(expected.Hearts, actual.Hearts);
        Assert.Equal(expected.Items, actual.Items);
        Assert.Equal(expected.PartsDone, actual.PartsDone);
        Assert.Equal(expected.GoldAt, actual.GoldAt);
    }

    private sealed class StoppedClock : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => Now;

        /// <summary>Nothing in the background waits.</summary>
        public override ITimer CreateTimer(TimerCallback callback, object? state, TimeSpan dueTime, TimeSpan period) =>
            base.CreateTimer(callback, state, TimeSpan.FromMilliseconds(1), period);
    }

    /// <summary>Counts what is sent to the database, and can lose the connection at the worst moment.</summary>
    private protected sealed class DatabaseWatch : DbCommandInterceptor, IDbTransactionInterceptor
    {
        public int Commands { get; set; }

        public bool LoseNextCommit { get; set; }

        public override ValueTask<InterceptionResult<DbDataReader>> ReaderExecutingAsync(
            DbCommand command,
            CommandEventData eventData,
            InterceptionResult<DbDataReader> result,
            CancellationToken cancellationToken = default)
        {
            Commands++;
            return ValueTask.FromResult(result);
        }

        public Task TransactionCommittedAsync(
            DbTransaction transaction, TransactionEndEventData eventData, CancellationToken cancellationToken = default)
        {
            var isLost = LoseNextCommit;
            LoseNextCommit = false;
            return isLost ? throw new NpgsqlException("Connection lost", new TimeoutException()) : Task.CompletedTask;
        }
    }
}
