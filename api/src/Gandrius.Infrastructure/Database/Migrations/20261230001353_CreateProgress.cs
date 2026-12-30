using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Gandrius.Infrastructure.Database.Migrations
{
    /// <inheritdoc />
    public partial class CreateProgress : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.EnsureSchema(
                name: "progress");

            migrationBuilder.CreateTable(
                name: "learners",
                schema: "progress",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    guest_key_hash = table.Column<byte[]>(type: "bytea", nullable: false),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    last_seen_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    revision = table.Column<int>(type: "integer", nullable: false),
                    event_count = table.Column<int>(type: "integer", nullable: false),
                    hearts = table.Column<int>(type: "integer", nullable: false),
                    next_heart_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    daily_goal = table.Column<int>(type: "integer", nullable: false),
                    sound_effects = table.Column<bool>(type: "boolean", nullable: false),
                    haptics = table.Column<bool>(type: "boolean", nullable: false),
                    learning_reason = table.Column<string>(type: "text", nullable: true),
                    start_level = table.Column<int>(type: "integer", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_learners", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "answers",
                schema: "progress",
                columns: table => new
                {
                    learner_id = table.Column<Guid>(type: "uuid", nullable: false),
                    event_id = table.Column<Guid>(type: "uuid", nullable: false),
                    position = table.Column<int>(type: "integer", nullable: false),
                    item_id = table.Column<string>(type: "text", nullable: false),
                    is_right = table.Column<bool>(type: "boolean", nullable: false),
                    is_practice = table.Column<bool>(type: "boolean", nullable: false),
                    is_repeat = table.Column<bool>(type: "boolean", nullable: false),
                    answered_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_answers", x => new { x.learner_id, x.event_id });
                    table.ForeignKey(
                        name: "fk_answers_learners_learner_id",
                        column: x => x.learner_id,
                        principalSchema: "progress",
                        principalTable: "learners",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "daily_xp",
                schema: "progress",
                columns: table => new
                {
                    learner_id = table.Column<Guid>(type: "uuid", nullable: false),
                    day = table.Column<DateOnly>(type: "date", nullable: false),
                    xp = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_daily_xp", x => new { x.learner_id, x.day });
                    table.ForeignKey(
                        name: "fk_daily_xp_learners_learner_id",
                        column: x => x.learner_id,
                        principalSchema: "progress",
                        principalTable: "learners",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "finished_lessons",
                schema: "progress",
                columns: table => new
                {
                    learner_id = table.Column<Guid>(type: "uuid", nullable: false),
                    event_id = table.Column<Guid>(type: "uuid", nullable: false),
                    position = table.Column<int>(type: "integer", nullable: false),
                    lesson_id = table.Column<string>(type: "text", nullable: false),
                    is_practice = table.Column<bool>(type: "boolean", nullable: false),
                    course_version = table.Column<int>(type: "integer", nullable: false),
                    mistakes = table.Column<int>(type: "integer", nullable: false),
                    xp = table.Column<int>(type: "integer", nullable: false),
                    finished_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    day = table.Column<DateOnly>(type: "date", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_finished_lessons", x => new { x.learner_id, x.event_id });
                    table.ForeignKey(
                        name: "fk_finished_lessons_learners_learner_id",
                        column: x => x.learner_id,
                        principalSchema: "progress",
                        principalTable: "learners",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "item_memory",
                schema: "progress",
                columns: table => new
                {
                    learner_id = table.Column<Guid>(type: "uuid", nullable: false),
                    item_id = table.Column<string>(type: "text", nullable: false),
                    strength = table.Column<int>(type: "integer", nullable: false),
                    due_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_item_memory", x => new { x.learner_id, x.item_id });
                    table.ForeignKey(
                        name: "fk_item_memory_learners_learner_id",
                        column: x => x.learner_id,
                        principalSchema: "progress",
                        principalTable: "learners",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "lessons_done",
                schema: "progress",
                columns: table => new
                {
                    learner_id = table.Column<Guid>(type: "uuid", nullable: false),
                    lesson_id = table.Column<string>(type: "text", nullable: false),
                    times = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_lessons_done", x => new { x.learner_id, x.lesson_id });
                    table.ForeignKey(
                        name: "fk_lessons_done_learners_learner_id",
                        column: x => x.learner_id,
                        principalSchema: "progress",
                        principalTable: "learners",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "ix_learners_guest_key_hash",
                schema: "progress",
                table: "learners",
                column: "guest_key_hash",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "answers",
                schema: "progress");

            migrationBuilder.DropTable(
                name: "daily_xp",
                schema: "progress");

            migrationBuilder.DropTable(
                name: "finished_lessons",
                schema: "progress");

            migrationBuilder.DropTable(
                name: "item_memory",
                schema: "progress");

            migrationBuilder.DropTable(
                name: "lessons_done",
                schema: "progress");

            migrationBuilder.DropTable(
                name: "learners",
                schema: "progress");
        }
    }
}
