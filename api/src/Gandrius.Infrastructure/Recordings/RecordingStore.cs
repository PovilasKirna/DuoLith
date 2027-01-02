using Gandrius.Application.Recordings;
using Gandrius.Infrastructure.Database;
using Microsoft.EntityFrameworkCore;

namespace Gandrius.Infrastructure.Recordings;

internal sealed class RecordingStore(GandriusDbContext database) : IRecordingStore
{
    /// <summary>Any number will do, as long as nothing else in this database locks it.</summary>
    public const long SpokenLock = 7_201_005;

    public async Task<IReadOnlyList<Recording>> ListSpokenAsync(CancellationToken cancellationToken)
    {
        var rows = await (
            from spoken in database.Spoken
            join recording in database.Recordings on spoken.Hash equals recording.Hash
            orderby spoken.Text
            select recording).AsNoTracking().ToListAsync(cancellationToken);
        return [.. rows.Select(row => row.ToRecording())];
    }

    public async Task<IReadOnlyList<Recording>> ListSpokenByVoiceAsync(CancellationToken cancellationToken)
    {
        var rows = await (
            from spoken in database.SpokenByVoice
            join recording in database.Recordings on spoken.Hash equals recording.Hash
            orderby spoken.Text, spoken.Voice
            select recording).AsNoTracking().ToListAsync(cancellationToken);
        return [.. rows.Select(row => row.ToRecording())];
    }

    public Task<int> AddMissingAsync(
        IReadOnlyList<Recording> recordings,
        IReadOnlyList<Recording> byVoice,
        DateTimeOffset at,
        CancellationToken cancellationToken) =>
        database.InLockedTransactionAsync(
            SpokenLock,
            async cancellation =>
            {
                var spoken = await database.Spoken.Select(row => row.Text).ToHashSetAsync(cancellation);
                var missing = recordings.Where(recording => !spoken.Contains(recording.Text)).ToList();
                var spokenByVoice = (await database.SpokenByVoice.Select(row => new { row.Text, row.Voice }).ToListAsync(cancellation))
                    .Select(row => (row.Text, row.Voice)).ToHashSet();
                var missingByVoice = byVoice
                    .Where(recording => !spokenByVoice.Contains((recording.Text, recording.Voice))).ToList();

                // A recording can be on both lists.
                var all = missing.Concat(missingByVoice).DistinctBy(recording => recording.Hash).ToList();
                var hashes = all.Select(recording => recording.Hash).ToList();
                var known = await database.Recordings
                    .Where(row => hashes.Contains(row.Hash)).Select(row => row.Hash)
                    .ToHashSetAsync(cancellation);
                database.AddRange(all
                    .Where(recording => !known.Contains(recording.Hash))
                    .Select(recording => StoredRecording.From(recording, at)));
                database.AddRange(missing.Select(recording => new SpokenRow { Text = recording.Text, Hash = recording.Hash }));
                database.AddRange(missingByVoice.Select(
                    recording => new SpokenByVoiceRow { Text = recording.Text, Voice = recording.Voice, Hash = recording.Hash }));
                await database.SaveChangesAsync(cancellation);
                return missing.Count + missingByVoice.Count;
            },
            cancellationToken);
}
