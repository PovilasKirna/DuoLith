using Gandrius.Application.Accounts;
using Gandrius.Application.Course;
using Gandrius.Application.Progress;
using Gandrius.Infrastructure.Database;
using Gandrius.Infrastructure.Progress;
using Microsoft.EntityFrameworkCore;

namespace Gandrius.Infrastructure.Accounts;

internal sealed class GuestJoiner(GandriusDbContext database, IReleaseStore releases) : IGuestJoiner
{
    public Task<GuestOutcome?> JoinAsync(
        RememberedLearner account,
        GuestKey guest,
        bool? add,
        bool hasUnsent,
        CheckedImport? import,
        DateTimeOffset now,
        CancellationToken cancellationToken) =>
        database.InTransactionAsync<GuestOutcome?>(
            async cancellation =>
            {
                if (await database.LockLearnerAsync(account.Id, cancellation) is not { } learner
                    || learner.Stamp != account.Stamp)
                {
                    return null;
                }

                return await database.Users.AnyAsync(user => user.LearnerId == learner.Id, cancellation)
                    ? await JoinAsync(learner, guest, add, hasUnsent, import, now.ToUniversalTime(), cancellation)
                    : GuestOutcome.NoAccount;
            },
            cancellationToken);

    private async Task<GuestOutcome> JoinAsync(
        Learner account,
        GuestKey key,
        bool? add,
        bool hasUnsent,
        CheckedImport? import,
        DateTimeOffset now,
        CancellationToken cancellationToken)
    {
        await database.LockGuestKeyAsync(key, cancellationToken);
        var guest = await database.Learners
            .FromSql($"SELECT * FROM progress.learners WHERE guest_key_hash = {key.Hash} FOR UPDATE")
            .SingleOrDefaultAsync(cancellationToken);
        if (guest is null)
        {
            // Settled before, or the browser never sent anything with this key.
            var ended = await database.EndedGuestKeys.AsNoTracking()
                .SingleOrDefaultAsync(row => row.Hash == key.Hash, cancellationToken);
            if (ended is null)
            {
                if (add is null && hasUnsent)
                {
                    return GuestOutcome.Ask;
                }

                if (add == true && import is not null)
                {
                    guest = database.Add(Learner.New(key, now)).Entity;
                }
                else
                {
                    ended = database.Add(new EndedGuestKey(key.Hash, add == false ? null : account.Id, now)).Entity;
                }

                await database.SaveChangesAsync(cancellationToken);
            }

            if (guest is null)
            {
                return ended!.LearnerId == account.Id ? GuestOutcome.Joined : GuestOutcome.LeftOut;
            }
        }

        if (add == true && import is not null)
        {
            await ImportAsync(guest, import, now, cancellationToken);
        }

        var hasProgress = await HasProgressAsync(guest, cancellationToken);
        if (add is null && (hasProgress || hasUnsent))
        {
            return GuestOutcome.Ask;
        }

        var joins = add != false;
        if (joins)
        {
            await CopyHistoryAsync(guest, account, cancellationToken);
            if (hasProgress)
            {
                var history = await History.LoadAsync(account, database, releases, cancellationToken);
                (await LearnerState.LoadAsync(account, database, cancellationToken)).Update(history.Replay().Saved, database);
            }
        }

        database.Add(new EndedGuestKey(key.Hash, joins ? account.Id : null, now));
        guest.GuestKeyHash = null;
        guest.JoinedId = joins ? account.Id : null;
        guest.DeletedAt = now;

        // Another tab, or a request on its way, can still have the guest's cookie.
        guest.Stamp = Guid.NewGuid();
        await database.SaveChangesAsync(cancellationToken);
        return joins ? GuestOutcome.Joined : GuestOutcome.LeftOut;
    }

    /// <summary>As if the browser had sent it while it still was the guest's.</summary>
    private async Task ImportAsync(
        Learner guest, CheckedImport import, DateTimeOffset now, CancellationToken cancellationToken)
    {
        if (guest.EventCount > 0
            || await database.Imports.AnyAsync(row => row.LearnerId == guest.Id, cancellationToken))
        {
            return;
        }

        database.Add(StoredImport.From(guest.Id, import, now));
        (await LearnerState.LoadAsync(guest, database, cancellationToken))
            .Update(import.ArrivedAt(now, guest.Revision + 1), database);
        await database.SaveChangesAsync(cancellationToken);
    }

    /// <summary>Everyone answers a few questions on their first visit. Those aren't progress.</summary>
    private async Task<bool> HasProgressAsync(Learner guest, CancellationToken cancellationToken) =>
        await database.Answers.AnyAsync(row => row.LearnerId == guest.Id, cancellationToken)
        || await database.FinishedLessons.AnyAsync(row => row.LearnerId == guest.Id, cancellationToken)
        || await database.Imports.AnyAsync(row => row.LearnerId == guest.Id, cancellationToken);

    /// <summary>
    /// Everything but the settings. The guest's events come after the account's, in the order they had. An event or import
    /// that the account has already isn't copied again.
    /// </summary>
    private async Task CopyHistoryAsync(Learner guest, Learner account, CancellationToken cancellationToken)
    {
        var first = account.EventCount;
        var known = database.EventIdsOf(account.Id);
        var answers = await database.Answers.AsNoTracking()
            .Where(row => row.LearnerId == guest.Id && !known.Contains(row.EventId))
            .ToListAsync(cancellationToken);
        database.AddRange(answers.Select(
            row => row with { LearnerId = account.Id, Position = first + row.Position, GuestId = guest.Id }));

        var placementAnswers = await database.PlacementAnswers.AsNoTracking()
            .Where(row => row.LearnerId == guest.Id && !known.Contains(row.EventId))
            .ToListAsync(cancellationToken);
        database.AddRange(placementAnswers.Select(
            row => row with { LearnerId = account.Id, Position = first + row.Position, GuestId = guest.Id }));

        var lessons = await database.FinishedLessons.AsNoTracking()
            .Where(row => row.LearnerId == guest.Id && !known.Contains(row.EventId))
            .ToListAsync(cancellationToken);
        database.AddRange(lessons.Select(
            row => row with { LearnerId = account.Id, Position = first + row.Position, GuestId = guest.Id }));

        var knownChanges = await database.KnownChanges.AsNoTracking()
            .Where(row => row.LearnerId == guest.Id && !known.Contains(row.EventId))
            .ToListAsync(cancellationToken);
        database.AddRange(knownChanges.Select(
            row => row with { LearnerId = account.Id, Position = first + row.Position, GuestId = guest.Id }));

        var imports = await database.Imports.AsNoTracking()
            .Where(row => row.LearnerId == guest.Id
                && !database.Imports.Any(own => own.LearnerId == account.Id && own.ImportId == row.ImportId))
            .ToListAsync(cancellationToken);
        database.AddRange(imports.Select(row => row with { LearnerId = account.Id, GuestId = guest.Id }));

        account.EventCount += guest.EventCount;
        account.LastEventAt = imports.Select(row => (DateTimeOffset?)row.ImportedAt)
            .Append(guest.LastEventAt).Append(account.LastEventAt).Max();
        await database.SaveChangesAsync(cancellationToken);
    }
}
