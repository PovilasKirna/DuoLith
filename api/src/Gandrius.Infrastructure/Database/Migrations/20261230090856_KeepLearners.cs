using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Gandrius.Infrastructure.Database.Migrations
{
    /// <inheritdoc />
    public partial class KeepLearners : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "fk_answers_learners_learner_id",
                schema: "progress",
                table: "answers");

            migrationBuilder.DropForeignKey(
                name: "fk_daily_xp_learners_learner_id",
                schema: "progress",
                table: "daily_xp");

            migrationBuilder.DropForeignKey(
                name: "fk_finished_lessons_learners_learner_id",
                schema: "progress",
                table: "finished_lessons");

            migrationBuilder.DropForeignKey(
                name: "fk_imports_learners_learner_id",
                schema: "progress",
                table: "imports");

            migrationBuilder.DropForeignKey(
                name: "fk_item_memory_learners_learner_id",
                schema: "progress",
                table: "item_memory");

            migrationBuilder.DropForeignKey(
                name: "fk_lessons_done_learners_learner_id",
                schema: "progress",
                table: "lessons_done");

            migrationBuilder.DropForeignKey(
                name: "fk_settings_changes_learners_learner_id",
                schema: "progress",
                table: "settings_changes");

            migrationBuilder.DropIndex(
                name: "ix_learners_last_seen_at",
                schema: "progress",
                table: "learners");

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "deleted_at",
                schema: "progress",
                table: "learners",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "ix_learners_last_seen_at",
                schema: "progress",
                table: "learners",
                column: "last_seen_at",
                filter: "deleted_at IS NULL");

            migrationBuilder.AddForeignKey(
                name: "fk_answers_learners_learner_id",
                schema: "progress",
                table: "answers",
                column: "learner_id",
                principalSchema: "progress",
                principalTable: "learners",
                principalColumn: "id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "fk_daily_xp_learners_learner_id",
                schema: "progress",
                table: "daily_xp",
                column: "learner_id",
                principalSchema: "progress",
                principalTable: "learners",
                principalColumn: "id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "fk_finished_lessons_learners_learner_id",
                schema: "progress",
                table: "finished_lessons",
                column: "learner_id",
                principalSchema: "progress",
                principalTable: "learners",
                principalColumn: "id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "fk_imports_learners_learner_id",
                schema: "progress",
                table: "imports",
                column: "learner_id",
                principalSchema: "progress",
                principalTable: "learners",
                principalColumn: "id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "fk_item_memory_learners_learner_id",
                schema: "progress",
                table: "item_memory",
                column: "learner_id",
                principalSchema: "progress",
                principalTable: "learners",
                principalColumn: "id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "fk_lessons_done_learners_learner_id",
                schema: "progress",
                table: "lessons_done",
                column: "learner_id",
                principalSchema: "progress",
                principalTable: "learners",
                principalColumn: "id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "fk_settings_changes_learners_learner_id",
                schema: "progress",
                table: "settings_changes",
                column: "learner_id",
                principalSchema: "progress",
                principalTable: "learners",
                principalColumn: "id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "fk_answers_learners_learner_id",
                schema: "progress",
                table: "answers");

            migrationBuilder.DropForeignKey(
                name: "fk_daily_xp_learners_learner_id",
                schema: "progress",
                table: "daily_xp");

            migrationBuilder.DropForeignKey(
                name: "fk_finished_lessons_learners_learner_id",
                schema: "progress",
                table: "finished_lessons");

            migrationBuilder.DropForeignKey(
                name: "fk_imports_learners_learner_id",
                schema: "progress",
                table: "imports");

            migrationBuilder.DropForeignKey(
                name: "fk_item_memory_learners_learner_id",
                schema: "progress",
                table: "item_memory");

            migrationBuilder.DropForeignKey(
                name: "fk_lessons_done_learners_learner_id",
                schema: "progress",
                table: "lessons_done");

            migrationBuilder.DropForeignKey(
                name: "fk_settings_changes_learners_learner_id",
                schema: "progress",
                table: "settings_changes");

            migrationBuilder.DropIndex(
                name: "ix_learners_last_seen_at",
                schema: "progress",
                table: "learners");

            migrationBuilder.DropColumn(
                name: "deleted_at",
                schema: "progress",
                table: "learners");

            migrationBuilder.CreateIndex(
                name: "ix_learners_last_seen_at",
                schema: "progress",
                table: "learners",
                column: "last_seen_at");

            migrationBuilder.AddForeignKey(
                name: "fk_answers_learners_learner_id",
                schema: "progress",
                table: "answers",
                column: "learner_id",
                principalSchema: "progress",
                principalTable: "learners",
                principalColumn: "id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "fk_daily_xp_learners_learner_id",
                schema: "progress",
                table: "daily_xp",
                column: "learner_id",
                principalSchema: "progress",
                principalTable: "learners",
                principalColumn: "id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "fk_finished_lessons_learners_learner_id",
                schema: "progress",
                table: "finished_lessons",
                column: "learner_id",
                principalSchema: "progress",
                principalTable: "learners",
                principalColumn: "id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "fk_imports_learners_learner_id",
                schema: "progress",
                table: "imports",
                column: "learner_id",
                principalSchema: "progress",
                principalTable: "learners",
                principalColumn: "id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "fk_item_memory_learners_learner_id",
                schema: "progress",
                table: "item_memory",
                column: "learner_id",
                principalSchema: "progress",
                principalTable: "learners",
                principalColumn: "id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "fk_lessons_done_learners_learner_id",
                schema: "progress",
                table: "lessons_done",
                column: "learner_id",
                principalSchema: "progress",
                principalTable: "learners",
                principalColumn: "id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "fk_settings_changes_learners_learner_id",
                schema: "progress",
                table: "settings_changes",
                column: "learner_id",
                principalSchema: "progress",
                principalTable: "learners",
                principalColumn: "id",
                onDelete: ReferentialAction.Cascade);
        }
    }
}
