using Gandrius.Application.Insights;
using Gandrius.Infrastructure.Database;
using Microsoft.EntityFrameworkCore;

namespace Gandrius.Infrastructure.Insights;

/// <summary>Reads the views that are also there for the SQL editor of the database.</summary>
internal sealed class InsightViews(GandriusDbContext database) : IInsights
{
    public async Task<IReadOnlyList<LearningWeek>> ListWeeksAsync(DateOnly from, CancellationToken cancellationToken) =>
        await database.Database.SqlQuery<LearningWeek>(
            $"""
            SELECT week AS monday, learners::int, new_learners::int, back_from_last_week::int, lessons_finished::int,
                coalesce(first_tries, 0)::int AS first_tries, coalesce(first_tries_right, 0)::int AS first_tries_right
            FROM insights.weeks
            LEFT JOIN (
                SELECT date_trunc('week', answered_at AT TIME ZONE 'UTC')::date AS week, count(*) AS first_tries,
                    count(*) FILTER (WHERE is_right) AS first_tries_right
                FROM insights.answers
                WHERE NOT is_repeat
                GROUP BY 1
            ) AS tries USING (week)
            WHERE week >= {from}
            """).ToListAsync(cancellationToken);

    public async Task<IReadOnlyList<LineTries>> ListLinesAsync(
        DateTimeOffset? from, int fewestTries, int fewestPeople, CancellationToken cancellationToken)
    {
        var start = from?.UtcDateTime ?? DateTime.UnixEpoch;
        return await database.Database.SqlQuery<LineTries>(
            $"""
            WITH tries AS (
                SELECT line, exercise, given, is_right, learner_id,
                    btrim(regexp_replace(lower(normalize(given) COLLATE "und-x-icu"), '[^[:alnum:]]+', ' ', 'g')) AS key
                FROM insights.current_answers
                WHERE NOT is_repeat AND answered_at >= {start}
            ),
            mistakes AS (
                SELECT DISTINCT ON (line, exercise) line, exercise,
                    mode() WITHIN GROUP (ORDER BY btrim(regexp_replace(given, '\s+', ' ', 'g'))) AS mistake
                FROM tries
                WHERE NOT is_right AND key <> ''
                GROUP BY line, exercise, key
                HAVING count(DISTINCT learner_id) >= {fewestPeople}
                ORDER BY line, exercise, count(DISTINCT learner_id) DESC, key
            ),
            counted AS (
                SELECT line, exercise, count(*)::int AS first_tries, (count(*) FILTER (WHERE is_right))::int AS first_tries_right
                FROM tries
                GROUP BY line, exercise
                HAVING count(*) >= {fewestTries}
            )
            SELECT line AS line_id, exercise, first_tries, first_tries_right, mistake
            FROM counted
            LEFT JOIN mistakes USING (line, exercise)
            ORDER BY first_tries_right::numeric / first_tries, first_tries DESC, line, exercise
            """).ToListAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<FirstTries>> CountFirstTriesAsync(int fewestTries, CancellationToken cancellationToken) =>
        await database.Database.SqlQuery<FirstTries>(
            $"""
            SELECT line AS line_id, count(*)::int AS count, (count(*) FILTER (WHERE is_right))::int AS right
            FROM insights.current_answers
            WHERE NOT is_repeat
            GROUP BY line
            HAVING count(*) >= {fewestTries}
            """).ToListAsync(cancellationToken);
}
