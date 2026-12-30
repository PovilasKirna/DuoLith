using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Gandrius.Infrastructure.Database.Migrations
{
    /// <summary>
    /// Views for people who look at the data, not for the app. Postgres refuses to change a column that a view uses, so a
    /// migration that does has to drop the views and make them again.
    /// </summary>
    public partial class ReadWhatPeopleAnswer : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(
                """
                CREATE SCHEMA insights;

                -- As learners see them: from the version of the course that is live.
                CREATE VIEW insights.live_lines AS
                SELECT line->>'id' AS line, line->'content'->>'text' AS lithuanian, line->'content'->>'translation' AS english
                FROM course.releases AS release, json_array_elements(release.content->'lines') AS line
                WHERE release.number = (SELECT release_number FROM course.release_activations ORDER BY id DESC LIMIT 1);

                -- Someone who picks a word gives its id, so its text is shown instead.
                CREATE VIEW insights.answers AS
                WITH everything AS (
                    SELECT answered_at, CASE WHEN is_practice THEN 'practice' ELSE 'lesson' END AS place,
                        learner_id, item_id, exercise, given, is_right, is_repeat
                    FROM progress.answers
                    UNION ALL
                    SELECT answered_at, 'placement test', learner_id, item_id, exercise, given, is_right, false
                    FROM progress.placement_answers
                )
                SELECT answered_at, place, topic.level_number AS level, topic.name AS topic, item_id AS line, asked.lithuanian,
                    asked.english, exercise,
                    CASE WHEN exercise IN ('picture', 'word') THEN coalesce(picked.lithuanian || ' (' || picked.english || ')', given)
                        ELSE given END AS given,
                    is_right, is_repeat, learner_id
                FROM everything
                LEFT JOIN insights.live_lines AS asked ON asked.line = item_id
                LEFT JOIN insights.live_lines AS picked ON picked.line = given AND exercise IN ('picture', 'word')
                LEFT JOIN course.lines AS draft ON draft.id = item_id
                LEFT JOIN course.topics AS topic ON topic.id = draft.topic_id;

                -- Hardest first. A second try comes after seeing the answer, so only first tries count.
                CREATE VIEW insights.lines AS
                SELECT round(100.0 * count(*) FILTER (WHERE is_right) / count(*)) AS percent_right, count(*) AS answers,
                    count(DISTINCT learner_id) AS learners, exercise, level, topic, line, lithuanian, english,
                    mode() WITHIN GROUP (ORDER BY lower(given)) FILTER (WHERE NOT is_right) AS most_common_mistake
                FROM insights.answers
                WHERE NOT is_repeat AND exercise IS NOT NULL
                GROUP BY exercise, level, topic, line, lithuanian, english
                ORDER BY percent_right, answers DESC;

                -- The same wrong answer from many people can be a right one that the course doesn't know.
                CREATE VIEW insights.wrong_answers AS
                SELECT count(DISTINCT learner_id) AS learners, count(*) AS times, exercise, line, lithuanian, english,
                    lower(given) AS given, max(answered_at) AS last_time
                FROM insights.answers
                WHERE NOT is_right AND given IS NOT NULL
                GROUP BY exercise, line, lithuanian, english, lower(given)
                ORDER BY learners DESC, times DESC;
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("DROP SCHEMA insights CASCADE");
        }
    }
}
