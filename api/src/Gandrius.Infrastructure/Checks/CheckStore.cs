using Gandrius.Application.Checks;
using Gandrius.Application.Recordings;
using Gandrius.Infrastructure.Admin;
using Gandrius.Infrastructure.Database;
using Gandrius.Infrastructure.Recordings;
using Microsoft.EntityFrameworkCore;

namespace Gandrius.Infrastructure.Checks;

internal sealed class CheckStore(GandriusDbContext database) : ICheckStore
{
    // Any number will do, as long as nothing else in this database locks it.
    internal const long CheckLock = 7_201_006;

    public Task SaveAsync(
        Guid by,
        IReadOnlyList<Check> checks,
        IReadOnlyList<Guid> takenBack,
        IReadOnlyDictionary<Guid, SoundPlace> chosenFor,
        DateTimeOffset at,
        CancellationToken cancellationToken) =>
        database.InTransactionAsync(
            async cancellation =>
            {
                if (chosenFor.Count > 0)
                {
                    await database.LockAsync(RecordingStore.SpokenLock, cancellation);
                }

                await database.LockAsync(CheckLock, cancellation);
                var ids = checks.Select(check => check.Id).ToList();
                var known = await database.Checks
                    .Where(row => ids.Contains(row.Id)).Select(row => row.Id)
                    .ToHashSetAsync(cancellation);
                var knownTakenBack = await database.ChecksTakenBack
                    .Where(row => row.By == by && takenBack.Contains(row.CheckId)).Select(row => row.CheckId)
                    .ToHashSetAsync(cancellation);
                database.AddRange(takenBack.Distinct().Except(knownTakenBack).Select(id => new TakenBackCheck(id, by, at)));

                // One at a time, because a batch may number them in another order.
                var added = checks.DistinctBy(check => check.Id).Where(check => !known.Contains(check.Id)).ToList();
                foreach (var check in added)
                {
                    database.Add(StoredCheck.From(check, by));
                    await database.SaveChangesAsync(cancellation);
                }

                await database.SaveChangesAsync(cancellation);

                // Only with the check itself. Sending it again would otherwise undo what someone has chosen since.
                foreach (var check in added)
                {
                    if (chosenFor.GetValueOrDefault(check.Id) is { } place && await StillCountsAsync(check, place, cancellation))
                    {
                        await database.LetSpeakAsync(place, check.Hash, by, check.At, cancellation);
                        await database.SaveChangesAsync(cancellation);
                    }
                }

                return true;
            },
            cancellationToken);

    /// <summary>A phone can have been offline for hours, and others can have listened to it in the meantime.</summary>
    private async Task<bool> StillCountsAsync(Check check, SoundPlace place, CancellationToken cancellationToken)
    {
        var sounds = SoundsThatCount();
        var soundsRight = await sounds
            .Where(row => row.Hash == check.Hash)
            .OrderByDescending(row => row.At).ThenByDescending(row => row.Number)
            .Select(row => row.IsRight)
            .FirstOrDefaultAsync(cancellationToken);
        if (!soundsRight || !await database.RecordingsFor(place).AnyAsync(row => row.Hash == check.Hash, cancellationToken))
        {
            return false;
        }

        var chosenSince = await database.Changes.AsNoTracking()
            .Where(change => change.Kind == ChangeKind.RecordingChosen && change.Subject == place.Text && change.At > check.At)
            .ToListAsync(cancellationToken);
        var played = await database.FindPlayedAsync(place, cancellationToken);
        return !chosenSince.Exists(change => change.ReadVoiceInTalks() == place.InTalksBy)
            // Someone who says that the one learners hear is right has chosen it too, without a change.
            && !await sounds.AnyAsync(
                row => row.IsRight && row.At > check.At && row.Hash != check.Hash && row.Hash == played,
                cancellationToken);
    }

    public async Task<IReadOnlyList<LatestCheck>> ListLatestAsync(CancellationToken cancellationToken)
    {
        // The newest of each person for the same thing. A sound is the same thing in every line that plays it.
        var rows = await database.Checks
            .FromSql(
                $"""
                SELECT DISTINCT ON (subject, CASE subject WHEN 'Text' THEN line_id END, hash, "by") *
                FROM course.checks
                WHERE NOT EXISTS (
                    SELECT FROM course.checks_taken_back AS undone
                    WHERE undone.check_id = checks.id AND undone."by" = checks."by")
                ORDER BY subject, CASE subject WHEN 'Text' THEN line_id END, hash, "by", at DESC, number DESC
                """)
            .AsNoTracking()
            .LeftJoin(
                database.Members,
                check => check.By,
                member => member.LearnerId,
                (check, member) => new { Check = check, Name = member == null ? null : member.Name })
            .OrderByDescending(row => row.Check.At).ThenByDescending(row => row.Check.Number)
            .ToListAsync(cancellationToken);
        return [.. rows.Select(row => new LatestCheck(row.Check.ToCheck(), row.Check.By, row.Name))];
    }

    public async Task<IReadOnlyList<Check>> ListWrongSoundsAsync(CancellationToken cancellationToken)
    {
        var rows = await SoundsThatCount().AsNoTracking()
            .Where(row => !row.IsRight)
            .OrderByDescending(row => row.At).ThenByDescending(row => row.Number)
            .ToListAsync(cancellationToken);
        return [.. rows.Select(row => row.ToCheck())];
    }

    private IQueryable<StoredCheck> SoundsThatCount() =>
        database.Checks.Where(row => row.Subject == CheckSubject.Sound
            && !database.ChecksTakenBack.Any(undone => undone.CheckId == row.Id && undone.By == row.By));
}
