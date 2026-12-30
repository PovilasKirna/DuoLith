using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Gandrius.Infrastructure.Database.Migrations
{
    /// <inheritdoc />
    public partial class CountEmails : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "email_counts",
                schema: "accounts",
                columns: table => new
                {
                    email = table.Column<string>(type: "text", nullable: false),
                    what = table.Column<string>(type: "text", nullable: false),
                    day = table.Column<DateOnly>(type: "date", nullable: false),
                    times = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_email_counts", x => new { x.email, x.what, x.day });
                });

            migrationBuilder.Sql(
                """
                -- How each email does. Weeks start on Monday, in UTC. A lesson counts when it was finished within a day of
                -- a reminder. Some of these people would have done one anyway.
                CREATE VIEW insights.emails AS
                WITH counts AS (
                    SELECT date_trunc('week', day)::date AS week, email,
                        coalesce(sum(times) FILTER (WHERE what = 'Sent'), 0) AS sent,
                        coalesce(sum(times) FILTER (WHERE what = 'NotSent'), 0) AS not_sent,
                        coalesce(sum(times) FILTER (WHERE what = 'Button'), 0) AS button,
                        coalesce(sum(times) FILTER (WHERE what = 'Footer'), 0) AS footer,
                        coalesce(sum(times) FILTER (WHERE what = 'CodeUsed'), 0) AS codes_used
                    FROM accounts.email_counts
                    GROUP BY 1, 2
                ),
                reminders AS (
                    SELECT date_trunc('week', noted_at AT TIME ZONE 'UTC')::date AS week,
                        CASE kind WHEN 'StreakReminder' THEN 'StreakEnds' ELSE kind END AS email,
                        count(*) AS people,
                        count(*) FILTER (WHERE EXISTS (
                            SELECT 1 FROM progress.finished_lessons AS lesson
                            WHERE lesson.learner_id = users.learner_id
                                AND finished_at >= noted_at AND finished_at < noted_at + interval '1 day')) AS practised
                    FROM accounts.sent_emails JOIN accounts.users ON users.id = user_id
                    GROUP BY 1, 2
                )
                SELECT week, email, sent, not_sent, button, round(100.0 * button / nullif(sent, 0)) AS percent_button, footer,
                    codes_used, practised, round(100.0 * practised / people) AS percent_practised
                FROM counts LEFT JOIN reminders USING (week, email)
                ORDER BY week DESC, email;
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("DROP VIEW insights.emails");

            migrationBuilder.DropTable(
                name: "email_counts",
                schema: "accounts");
        }
    }
}
