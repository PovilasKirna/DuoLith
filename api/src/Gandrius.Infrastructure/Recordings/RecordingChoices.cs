using Gandrius.Application.Checks;
using Gandrius.Application.Recordings;
using Gandrius.Infrastructure.Admin;
using Gandrius.Infrastructure.Checks;
using Gandrius.Infrastructure.Database;
using Microsoft.EntityFrameworkCore;

namespace Gandrius.Infrastructure.Recordings;

internal sealed class RecordingChoices(GandriusDbContext database) : IRecordingChoices
{
    public async Task<IReadOnlyList<KeptRecording>> ListAsync(string text, CancellationToken cancellationToken)
    {
        var rows = await database.Recordings.AsNoTracking()
            .Where(recording => recording.Text == text)
            .OrderByDescending(recording => recording.AddedAt).ThenBy(recording => recording.Hash)
            .Select(recording => new
            {
                Recording = recording,
                IsSpoken = database.Spoken.Any(spoken => spoken.Text == text && spoken.Hash == recording.Hash),
            })
            .ToListAsync(cancellationToken);
        return [.. rows.Select(row => new KeptRecording(row.Recording.ToRecording(), row.Recording.AddedAt, row.IsSpoken))];
    }

    public async Task<IReadOnlyDictionary<string, NewRecordings>> FindNewAsync(CancellationToken cancellationToken)
    {
        var rows = await database.Recordings.AsNoTracking()
            .Where(recording => !database.Spoken.Any(spoken => spoken.Text == recording.Text
                && database.Recordings.Any(current => current.Hash == spoken.Hash && current.AddedAt >= recording.AddedAt)))
            .OrderByDescending(recording => recording.AddedAt).ThenBy(recording => recording.Hash)
            .ToListAsync(cancellationToken);
        return rows
            .GroupBy(recording => recording.Text)
            .ToDictionary(group => group.Key, group => new NewRecordings(group.Count(), group.First().ToRecording()));
    }

    public Task<bool> ChooseAsync(
        string text, string hash, string lineId, Guid by, DateTimeOffset at, CancellationToken cancellationToken) =>
        database.InLockedTransactionAsync(
            RecordingStore.SpokenLock,
            async cancellation =>
            {
                if (!await database.Recordings.AnyAsync(row => row.Text == text && row.Hash == hash, cancellation))
                {
                    return false;
                }

                var spoken = await database.Spoken.SingleOrDefaultAsync(row => row.Text == text, cancellation);
                if (spoken?.Hash != hash)
                {
                    database.Add(StoredChange.OfRecording(at, by, text, spoken?.Hash, hash));
                    if (spoken is null)
                    {
                        database.Add(new SpokenRow { Text = text, Hash = hash });
                    }
                    else
                    {
                        spoken.Hash = hash;
                    }
                }

                // Always after the other one. Without it, a check that's being saved now would be missed.
                const long checkLock = CheckStore.CheckLock;
                await database.Database.ExecuteSqlAsync($"SELECT pg_advisory_xact_lock({checkLock})", cancellation);
                var isChecked = await database.Checks.AnyAsync(
                    check => check.Subject == CheckSubject.Sound && check.Hash == hash
                        && !database.ChecksTakenBack.Any(undone => undone.CheckId == check.Id && undone.By == check.By),
                    cancellation);
                if (!isChecked)
                {
                    database.Add(StoredCheck.From(
                        new Check(Guid.NewGuid(), lineId, CheckSubject.Sound, hash, IsRight: true, Note: null, at), by));
                }

                await database.SaveChangesAsync(cancellation);
                return true;
            },
            cancellationToken);
}
