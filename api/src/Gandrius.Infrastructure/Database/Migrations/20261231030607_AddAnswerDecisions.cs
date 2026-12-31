using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Gandrius.Infrastructure.Database.Migrations
{
    /// <inheritdoc />
    public partial class AddAnswerDecisions : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "answer_decisions",
                schema: "course",
                columns: table => new
                {
                    line_id = table.Column<string>(type: "text", nullable: false),
                    key = table.Column<string>(type: "text", nullable: false),
                    given = table.Column<string>(type: "text", nullable: false),
                    is_accepted = table.Column<bool>(type: "boolean", nullable: false),
                    by = table.Column<Guid>(type: "uuid", nullable: false),
                    at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_answer_decisions", x => new { x.line_id, x.key });
                });

            // Without the texts, because the panel shows it next to those of the draft.
            migrationBuilder.Sql(
                """
                -- Answers to each line as it is in the live version. After a line has changed, only those from people who had
                -- the new text on their screen. The oldest answers don't say which version it was. They count until the line
                -- changes. The first version changed nothing, because there was none before it.
                CREATE VIEW insights.current_answers AS
                WITH live AS (
                    SELECT release_number AS version FROM course.release_activations ORDER BY id DESC LIMIT 1
                ),
                changed AS (
                    SELECT line_id, max(release_number) FILTER (WHERE release_number <= version) AS since,
                        min(release_number) FILTER (WHERE release_number > version) AS until
                    FROM course.line_changes, live
                    WHERE release_number > 1
                    GROUP BY line_id
                ),
                everything AS (
                    SELECT answered_at, learner_id, item_id, exercise, given, is_right, is_repeat, course_version
                    FROM progress.answers
                    UNION ALL
                    SELECT answered_at, learner_id, item_id, exercise, given, is_right, false, course_version
                    FROM progress.placement_answers
                )
                SELECT answered_at, learner_id, item_id AS line, exercise, given, is_right, is_repeat
                FROM everything
                LEFT JOIN changed ON line_id = item_id
                WHERE exercise IS NOT NULL
                    AND learner_id NOT IN (SELECT id FROM progress.learners WHERE joined_id IS NOT NULL)
                    AND coalesce(course_version, 0) >= coalesce(since, 0)
                    AND (until IS NULL OR coalesce(course_version, 0) < until);
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("DROP VIEW insights.current_answers");

            migrationBuilder.DropTable(
                name: "answer_decisions",
                schema: "course");
        }
    }
}
