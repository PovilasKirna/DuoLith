using Gandrius.Application.Recordings;
using Gandrius.Tests.Support;
using Npgsql;

namespace Gandrius.Infrastructure.Tests.Recordings;

public sealed class RecordingStoreTests : DatabaseTest
{
    private static readonly DateTimeOffset Now = new(2026, 12, 30, 12, 0, 0, TimeSpan.Zero);

    private static readonly Recording Cat = new("katė", "c1", Voice.Rima, RecordingWay.Sentence, 7, "Čia yra katė.", "Here is a cat.");
    private static readonly Recording Dog = new("šuo", "d1", Voice.Will, RecordingWay.WordsBefore);

    [PostgresFact]
    public async Task ATextPlaysItsFirstRecordingUntilAnotherIsChosen()
    {
        Assert.Equal(1, await AddAsync(Cat));
        Assert.Equal(1, await AddAsync(Dog, Cat with { Hash = "c2" }));

        Assert.Equal([Cat, Dog], await ListAsync());
        Assert.Equal(2, await Database.QueryAsync<long>("SELECT count(*) FROM course.recordings"));
    }

    [PostgresFact]
    public async Task ARecordingThatIsKnownCanBePlayedAgain()
    {
        await AddAsync(Cat);
        await Database.ExecuteAsync("DELETE FROM course.spoken");

        Assert.Equal(1, await AddAsync(Cat));

        Assert.Equal([Cat], await ListAsync());
    }

    [PostgresFact]
    public async Task TwoAtTheSameTimeAddEachTextOnce()
    {
        var added = await Task.WhenAll(Enumerable.Range(0, 5).Select(_ => AddAsync(Cat, Dog)));

        Assert.Equal(2, added.Sum());
    }

    [PostgresFact]
    public async Task TheDatabaseKeepsRecordingsAndWhoseTheyAre()
    {
        await AddAsync(Cat, Dog);

        foreach (var (sql, state) in ((string, string)[])
            [
                ("UPDATE course.recordings SET voice = 'Will'", PostgresErrorCodes.IntegrityConstraintViolation),
                ("DELETE FROM course.recordings", PostgresErrorCodes.IntegrityConstraintViolation),
                ("TRUNCATE course.recordings CASCADE", PostgresErrorCodes.IntegrityConstraintViolation),
                ("UPDATE course.spoken SET hash = 'c1' WHERE text = 'šuo'", PostgresErrorCodes.ForeignKeyViolation),
            ])
        {
            Assert.Equal(state, (await Assert.ThrowsAsync<PostgresException>(() => Database.ExecuteAsync(sql))).SqlState);
        }
    }

    private Task<int> AddAsync(params Recording[] recordings) =>
        RunAsync<IRecordingStore, int>(store => store.AddMissingAsync(recordings, Now, default));

    private Task<IReadOnlyList<Recording>> ListAsync() =>
        RunAsync<IRecordingStore, IReadOnlyList<Recording>>(store => store.ListSpokenAsync(default));
}
