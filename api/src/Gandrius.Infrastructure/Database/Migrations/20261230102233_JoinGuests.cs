using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Gandrius.Infrastructure.Database.Migrations
{
    /// <summary>
    /// A guest who joins an account keeps their history, and the account gets a copy. The views only count the copy.
    /// </summary>
    public partial class JoinGuests : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropPrimaryKey(
                name: "pk_imports",
                schema: "progress",
                table: "imports");

            migrationBuilder.AddColumn<Guid>(
                name: "guest_id",
                schema: "progress",
                table: "placement_answers",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "joined_id",
                schema: "progress",
                table: "learners",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "guest_id",
                schema: "progress",
                table: "imports",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "guest_id",
                schema: "progress",
                table: "finished_lessons",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "guest_id",
                schema: "progress",
                table: "answers",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddPrimaryKey(
                name: "pk_imports",
                schema: "progress",
                table: "imports",
                columns: new[] { "learner_id", "import_id" });

            migrationBuilder.CreateIndex(
                name: "ix_learners_joined_id",
                schema: "progress",
                table: "learners",
                column: "joined_id");

            migrationBuilder.AddForeignKey(
                name: "fk_learners_learners_joined_id",
                schema: "progress",
                table: "learners",
                column: "joined_id",
                principalSchema: "progress",
                principalTable: "learners",
                principalColumn: "id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.Sql(
                Views("WHERE learner_id NOT IN (SELECT id FROM progress.learners WHERE joined_id IS NOT NULL)"));
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // Without the new columns, nobody could tell the copies from the originals, which stay.
            migrationBuilder.Sql(
                Views("")
                + """

                DELETE FROM progress.answers WHERE guest_id IS NOT NULL;
                DELETE FROM progress.placement_answers WHERE guest_id IS NOT NULL;
                DELETE FROM progress.finished_lessons WHERE guest_id IS NOT NULL;
                DELETE FROM progress.imports WHERE guest_id IS NOT NULL;
                """);

            migrationBuilder.DropForeignKey(
                name: "fk_learners_learners_joined_id",
                schema: "progress",
                table: "learners");

            migrationBuilder.DropIndex(
                name: "ix_learners_joined_id",
                schema: "progress",
                table: "learners");

            migrationBuilder.DropPrimaryKey(
                name: "pk_imports",
                schema: "progress",
                table: "imports");

            migrationBuilder.DropColumn(
                name: "guest_id",
                schema: "progress",
                table: "placement_answers");

            migrationBuilder.DropColumn(
                name: "joined_id",
                schema: "progress",
                table: "learners");

            migrationBuilder.DropColumn(
                name: "guest_id",
                schema: "progress",
                table: "imports");

            migrationBuilder.DropColumn(
                name: "guest_id",
                schema: "progress",
                table: "finished_lessons");

            migrationBuilder.DropColumn(
                name: "guest_id",
                schema: "progress",
                table: "answers");

            migrationBuilder.AddPrimaryKey(
                name: "pk_imports",
                schema: "progress",
                table: "imports",
                column: "learner_id");
        }

        /// <summary>The same as in ReadWhatPeopleAnswer, but for the learners.</summary>
        private static string Views(string learners) =>
            $$"""
            CREATE OR REPLACE VIEW insights.answers AS
            WITH everything AS (
                SELECT answered_at, CASE WHEN is_practice THEN 'practice' ELSE 'lesson' END AS place,
                    learner_id, item_id, exercise, given, is_right, is_repeat
                FROM progress.answers
                {{learners}}
                UNION ALL
                SELECT answered_at, 'placement test', learner_id, item_id, exercise, given, is_right, false
                FROM progress.placement_answers
                {{learners}}
            )
            SELECT answered_at, place, asked.level, asked.topic, item_id AS line, asked.lithuanian, asked.english, exercise,
                CASE WHEN exercise IN ('picture', 'word') THEN coalesce(picked.lithuanian || ' (' || picked.english || ')', given)
                    ELSE given END AS given,
                is_right, is_repeat, learner_id
            FROM everything
            LEFT JOIN insights.live_lines AS asked ON asked.line = item_id
            LEFT JOIN insights.live_lines AS picked ON picked.line = given AND exercise IN ('picture', 'word');

            CREATE OR REPLACE VIEW insights.weeks AS
            WITH answers AS (
                SELECT date_trunc('week', answered_at AT TIME ZONE 'UTC')::date AS week, learner_id, is_right, is_repeat
                FROM insights.answers
            ),
            finished AS (
                SELECT date_trunc('week', finished_at AT TIME ZONE 'UTC')::date AS week, learner_id, is_practice
                FROM progress.finished_lessons
                {{learners}}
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
            """;
    }
}
