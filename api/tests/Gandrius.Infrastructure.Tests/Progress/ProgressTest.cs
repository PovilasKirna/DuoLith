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

namespace Gandrius.Infrastructure.Tests.Progress;

/// <summary>A database with a small live course, at a fixed time, and shorter ways to do what a browser does.</summary>
public abstract class ProgressTest : DatabaseTest
{
    protected static readonly DateTimeOffset Now = new(2026, 12, 29, 18, 30, 0, TimeSpan.Zero);
    protected static readonly DateOnly Today = new(2026, 12, 29);

    private protected DatabaseWatch Watch { get; } = new();

    public override async Task InitializeAsync()
    {
        await base.InitializeAsync();
        await RunAsync<ICourseDraftStore>(drafts => drafts.ReplaceAsync(SmallCourse.Create(), default));
        await RunAsync<ReleaseCourse>(release => release.ExecuteAsync(default));
    }

    protected override void ConfigureServices(IServiceCollection services) => services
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
            return await learners.FindAsync(key, default) ?? await learners.CreateAsync(key, Now, default);
        });

    protected Task<SavedProgress?> ReadAsync(Guid learner) =>
        RunAsync<ILearnerStore, SavedProgress?>(learners => learners.FindProgressAsync(learner, default));

    protected Task<SavedProgress?> SendAsync(Guid learner, params ProgressEvent[] events)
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

    protected static LessonFinished Finished(string lesson, DateTimeOffset? at = null, DateOnly? day = null) =>
        new(Guid.NewGuid(), new FinishedLesson(lesson, IsPractice: false, Mistakes: 1, at ?? Now, day ?? Today));

    protected static SettingsChanged Changed(LearnerSettings settings) => new(Guid.NewGuid(), settings, Now);

    // Records compare dictionaries by reference, so each part is compared by itself.
    protected static void AssertSame(LearnerProgress expected, LearnerProgress actual)
    {
        Assert.Equal(expected.LessonsDone, actual.LessonsDone);
        Assert.Equal(expected.XpByDay, actual.XpByDay);
        Assert.Equal(expected.Hearts, actual.Hearts);
        Assert.Equal(expected.Items, actual.Items);
    }

    private sealed class StoppedClock : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => Now;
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
