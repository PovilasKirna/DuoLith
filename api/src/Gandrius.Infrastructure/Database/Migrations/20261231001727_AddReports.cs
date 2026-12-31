using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Gandrius.Infrastructure.Database.Migrations
{
    /// <inheritdoc />
    public partial class AddReports : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "reports",
                schema: "progress",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    item_id = table.Column<string>(type: "text", nullable: false),
                    exercise = table.Column<string>(type: "text", nullable: false),
                    problem = table.Column<string>(type: "text", nullable: false),
                    course_version = table.Column<int>(type: "integer", nullable: false),
                    answer_id = table.Column<Guid>(type: "uuid", nullable: true),
                    reported_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_reports", x => x.id);
                });

            // An answer is there twice once its guest has joined an account. As everywhere, the texts are those of today.
            // Only the answers of reports are sorted, because there are few of those and very many answers.
            migrationBuilder.Sql(
                """
                CREATE VIEW insights.reports AS
                SELECT reported_at, problem, asked.level, asked.topic, reports.item_id AS line, asked.lithuanian, asked.english,
                    exercise, course_version, is_right,
                    CASE WHEN exercise IN ('picture', 'word') THEN coalesce(picked.lithuanian || ' (' || picked.english || ')', given)
                        ELSE given END AS given
                FROM progress.reports
                LEFT JOIN (SELECT DISTINCT ON (event_id, item_id) event_id, item_id, given, is_right FROM progress.answers
                        WHERE event_id IN (SELECT answer_id FROM progress.reports)) AS answers
                    ON answers.event_id = answer_id AND answers.item_id = reports.item_id
                LEFT JOIN insights.live_lines AS asked ON asked.line = reports.item_id
                LEFT JOIN insights.live_lines AS picked ON picked.line = given AND exercise IN ('picture', 'word')
                ORDER BY reported_at DESC;
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("DROP VIEW insights.reports");

            migrationBuilder.DropTable(
                name: "reports",
                schema: "progress");
        }
    }
}
