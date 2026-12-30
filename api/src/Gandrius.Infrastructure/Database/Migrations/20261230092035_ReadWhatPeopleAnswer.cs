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
                -- A line that comes back in a later topic belongs to the first one.
                CREATE VIEW insights.live_lines AS
                WITH live AS (
                    SELECT content FROM course.releases
                    WHERE number = (SELECT release_number FROM course.release_activations ORDER BY id DESC LIMIT 1)
                ),
                taught AS (
                    SELECT DISTINCT ON (line) line, (level->>'number')::integer AS level, topic->>'name' AS topic
                    FROM live, json_array_elements(content->'levels') WITH ORDINALITY AS levels (level, level_position),
                        json_array_elements(level->'topics') WITH ORDINALITY AS topics (topic, topic_position),
                        json_array_elements(topic->'lessons') AS lesson, json_array_elements_text(lesson) AS line
                    ORDER BY line, level_position, topic_position
                )
                SELECT line_json->>'id' AS line, level, topic, line_json->'content'->>'text' AS lithuanian,
                    line_json->'content'->>'translation' AS english
                FROM live, json_array_elements(content->'lines') AS lines (line_json)
                LEFT JOIN taught ON taught.line = line_json->>'id';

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
                SELECT answered_at, place, asked.level, asked.topic, item_id AS line, asked.lithuanian, asked.english, exercise,
                    CASE WHEN exercise IN ('picture', 'word') THEN coalesce(picked.lithuanian || ' (' || picked.english || ')', given)
                        ELSE given END AS given,
                    is_right, is_repeat, learner_id
                FROM everything
                LEFT JOIN insights.live_lines AS asked ON asked.line = item_id
                LEFT JOIN insights.live_lines AS picked ON picked.line = given AND exercise IN ('picture', 'word');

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

                -- Weeks start on Monday, in UTC. The last one isn't over yet.
                CREATE VIEW insights.weeks AS
                WITH answers AS (
                    SELECT date_trunc('week', answered_at AT TIME ZONE 'UTC')::date AS week, learner_id, is_right, is_repeat
                    FROM insights.answers
                ),
                finished AS (
                    SELECT date_trunc('week', finished_at AT TIME ZONE 'UTC')::date AS week, learner_id, is_practice
                    FROM progress.finished_lessons
                ),
                active AS (
                    SELECT week, learner_id, min(week) OVER learner AS first_week, lag(week) OVER learner AS week_before
                    FROM (SELECT week, learner_id FROM answers UNION SELECT week, learner_id FROM finished) AS weeks
                    WINDOW learner AS (PARTITION BY learner_id ORDER BY week)
                ),
                learners AS (
                    SELECT week, count(*) AS learners, count(*) FILTER (WHERE week = first_week) AS new_learners,
                        count(*) FILTER (WHERE week_before = week - 7) AS back_from_last_week
                    FROM active
                    GROUP BY week
                ),
                marks AS (
                    SELECT week, count(*) AS answers,
                        round(100.0 * count(*) FILTER (WHERE is_right AND NOT is_repeat)
                            / nullif(count(*) FILTER (WHERE NOT is_repeat), 0)) AS percent_right
                    FROM answers
                    GROUP BY week
                ),
                lessons AS (
                    SELECT week, count(*) AS lessons_finished
                    FROM finished
                    WHERE NOT is_practice
                    GROUP BY week
                )
                SELECT week, learners, new_learners, back_from_last_week, coalesce(lessons_finished, 0) AS lessons_finished,
                    coalesce(answers, 0) AS answers, percent_right
                FROM learners LEFT JOIN marks USING (week) LEFT JOIN lessons USING (week)
                ORDER BY week DESC;

                -- Shows whether a line got easier after someone changed it or its marking.
                CREATE VIEW insights.line_weeks AS
                SELECT date_trunc('week', answered_at AT TIME ZONE 'UTC')::date AS week, line, lithuanian, exercise,
                    round(100.0 * count(*) FILTER (WHERE is_right) / count(*)) AS percent_right, count(*) AS answers,
                    count(DISTINCT learner_id) AS learners
                FROM insights.answers
                WHERE NOT is_repeat AND exercise IS NOT NULL
                GROUP BY 1, line, lithuanian, exercise
                ORDER BY line, exercise, week DESC;
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("DROP SCHEMA insights CASCADE");
        }
    }
}
