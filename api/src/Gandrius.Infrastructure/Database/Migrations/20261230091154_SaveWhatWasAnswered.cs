using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Gandrius.Infrastructure.Database.Migrations
{
    /// <inheritdoc />
    public partial class SaveWhatWasAnswered : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "exercise",
                schema: "progress",
                table: "answers",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "given",
                schema: "progress",
                table: "answers",
                type: "text",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "placement_answers",
                schema: "progress",
                columns: table => new
                {
                    learner_id = table.Column<Guid>(type: "uuid", nullable: false),
                    event_id = table.Column<Guid>(type: "uuid", nullable: false),
                    position = table.Column<int>(type: "integer", nullable: false),
                    item_id = table.Column<string>(type: "text", nullable: false),
                    is_right = table.Column<bool>(type: "boolean", nullable: false),
                    answered_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    exercise = table.Column<string>(type: "text", nullable: false),
                    given = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_placement_answers", x => new { x.learner_id, x.event_id });
                    table.ForeignKey(
                        name: "fk_placement_answers_learners_learner_id",
                        column: x => x.learner_id,
                        principalSchema: "progress",
                        principalTable: "learners",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "placement_answers",
                schema: "progress");

            migrationBuilder.DropColumn(
                name: "exercise",
                schema: "progress",
                table: "answers");

            migrationBuilder.DropColumn(
                name: "given",
                schema: "progress",
                table: "answers");
        }
    }
}
