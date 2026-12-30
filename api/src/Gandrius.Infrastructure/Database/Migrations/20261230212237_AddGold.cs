using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Gandrius.Infrastructure.Database.Migrations
{
    /// <inheritdoc />
    public partial class AddGold : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "gold_at",
                schema: "progress",
                table: "lessons_done",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "is_hard",
                schema: "progress",
                table: "finished_lessons",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<int>(
                name: "part",
                schema: "progress",
                table: "finished_lessons",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "parts",
                schema: "progress",
                table: "finished_lessons",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "lesson_id",
                schema: "progress",
                table: "answers",
                type: "text",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "step_parts",
                schema: "progress",
                columns: table => new
                {
                    learner_id = table.Column<Guid>(type: "uuid", nullable: false),
                    lesson_id = table.Column<string>(type: "text", nullable: false),
                    finished = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_step_parts", x => new { x.learner_id, x.lesson_id });
                    table.ForeignKey(
                        name: "fk_step_parts_learners_learner_id",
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
                name: "step_parts",
                schema: "progress");

            migrationBuilder.DropColumn(
                name: "gold_at",
                schema: "progress",
                table: "lessons_done");

            migrationBuilder.DropColumn(
                name: "is_hard",
                schema: "progress",
                table: "finished_lessons");

            migrationBuilder.DropColumn(
                name: "part",
                schema: "progress",
                table: "finished_lessons");

            migrationBuilder.DropColumn(
                name: "parts",
                schema: "progress",
                table: "finished_lessons");

            migrationBuilder.DropColumn(
                name: "lesson_id",
                schema: "progress",
                table: "answers");
        }
    }
}
