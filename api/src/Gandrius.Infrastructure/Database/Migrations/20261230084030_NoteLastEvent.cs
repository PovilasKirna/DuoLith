using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Gandrius.Infrastructure.Database.Migrations
{
    /// <inheritdoc />
    public partial class NoteLastEvent : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "last_event_at",
                schema: "progress",
                table: "learners",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.Sql(
                """
                UPDATE progress.learners SET last_event_at = greatest(
                    (SELECT max(answered_at) FROM progress.answers WHERE learner_id = learners.id),
                    (SELECT max(finished_at) FROM progress.finished_lessons WHERE learner_id = learners.id),
                    (SELECT max(changed_at) FROM progress.settings_changes WHERE learner_id = learners.id));
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "last_event_at",
                schema: "progress",
                table: "learners");
        }
    }
}
