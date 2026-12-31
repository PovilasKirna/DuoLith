using Gandrius.Application.Checks;
using Gandrius.Infrastructure.Database;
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
        DateTimeOffset at,
        CancellationToken cancellationToken) =>
        database.InLockedTransactionAsync(
            CheckLock,
            async cancellation =>
            {
                var ids = checks.Select(check => check.Id).ToList();
                var known = await database.Checks
                    .Where(row => ids.Contains(row.Id)).Select(row => row.Id)
                    .ToHashSetAsync(cancellation);
                var knownTakenBack = await database.ChecksTakenBack
                    .Where(row => row.By == by && takenBack.Contains(row.CheckId)).Select(row => row.CheckId)
                    .ToHashSetAsync(cancellation);
                database.AddRange(takenBack.Distinct().Except(knownTakenBack).Select(id => new TakenBackCheck(id, by, at)));

                // One at a time, because a batch may number them in another order.
                foreach (var check in checks.DistinctBy(check => check.Id).Where(check => !known.Contains(check.Id)))
                {
                    database.Add(StoredCheck.From(check, by));
                    await database.SaveChangesAsync(cancellation);
                }

                return await database.SaveChangesAsync(cancellation);
            },
            cancellationToken);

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
}
