using Gandrius.Application.Answers;
using Gandrius.Application.Course;
using Gandrius.Domain.Course;
using Gandrius.Infrastructure.Admin;
using Gandrius.Infrastructure.Course;
using Gandrius.Infrastructure.Database;
using Microsoft.EntityFrameworkCore;

namespace Gandrius.Infrastructure.Answers;

internal sealed class WrongAnswers(GandriusDbContext database) : IWrongAnswers
{
    public async Task<IReadOnlyList<WrongAnswer>> ListAsync(int fewestPeople, CancellationToken cancellationToken) =>
        await database.Database.SqlQuery<WrongAnswer>(
            $"""
            SELECT line AS line_id, mode() WITHIN GROUP (ORDER BY btrim(regexp_replace(given, '\s+', ' ', 'g'))) AS given,
                array_agg(DISTINCT exercise ORDER BY exercise) AS exercises, count(DISTINCT learner_id)::int AS people
            FROM insights.current_answers
            WHERE NOT is_right AND exercise IN ('typing', 'sentence') AND given COLLATE "und-x-icu" ~ '[[:alnum:]]'
            GROUP BY line, btrim(regexp_replace(lower(normalize(given) COLLATE "und-x-icu"), '[^[:alnum:]]+', ' ', 'g'))
            HAVING count(DISTINCT learner_id) >= {fewestPeople}
            ORDER BY people DESC, max(answered_at) DESC
            """).ToListAsync(cancellationToken);

    public async Task<IReadOnlyList<AnswerDecision>> ListDecisionsAsync(CancellationToken cancellationToken) =>
        await (
            from row in database.AnswerDecisions.AsNoTracking()
            join member in database.Members on row.By equals member.LearnerId into members
            from member in members.DefaultIfEmpty()
            orderby row.At descending
            select new AnswerDecision(row.LineId, row.Given, row.IsAccepted, member == null ? null : member.Name, row.At))
        .ToListAsync(cancellationToken);

    public Task<DecisionResult> DecideAsync(NewDecision decision, CancellationToken cancellationToken) =>
        database.InLockedTransactionAsync(
            CourseDraftStore.DraftLock,
            async cancellation =>
            {
                var (lineId, version, given, isAccepted, by, at) = decision;
                if (await database.Lines.SingleOrDefaultAsync(row => row.Id == lineId, cancellation)
                    is not { Content: Phrase phrase, TakenOutAt: null } line)
                {
                    return DecisionResult.NotFound;
                }

                // Before the version, because whoever asks twice has changed it the first time.
                var isRight = phrase.HasAnswer(given);
                if (isRight && !isAccepted)
                {
                    return DecisionResult.AlreadyRight;
                }

                if (!isRight && line.Version != version)
                {
                    return DecisionResult.ChangedSince;
                }

                var isAdded = isAccepted && !isRight;
                if (isAdded)
                {
                    var more = phrase.WithAnswer(given);
                    if (more.Alternatives.Count > LineLimits.MostTexts || more.Alternatives[^1].Length > LineLimits.MostLetters)
                    {
                        return DecisionResult.TooMuch;
                    }

                    var before = LineState.Of(line);
                    line.Rewrite(more);
                    database.Add(StoredChange.OfLine(
                        at, by, ChangeKind.LineChanged, line.Id, before, LineState.Of(line)));
                }

                var key = AnswerText.KeyOf(given);
                var earlier = await database.AnswerDecisions
                    .SingleOrDefaultAsync(row => row.LineId == lineId && row.Key == key, cancellation);
                if (earlier is null)
                {
                    database.Add(new StoredAnswerDecision(lineId, key) { Given = given, IsAccepted = isAccepted, By = by, At = at });
                }
                else if (isAdded || earlier.IsAccepted != isAccepted)
                {
                    (earlier.IsAccepted, earlier.By, earlier.At) = (isAccepted, by, at);
                }

                await database.SaveChangesAsync(cancellation);
                return DecisionResult.Done;
            },
            cancellationToken);
}
