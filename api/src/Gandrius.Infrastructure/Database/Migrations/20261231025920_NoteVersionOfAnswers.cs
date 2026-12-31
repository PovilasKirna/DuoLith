using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Gandrius.Infrastructure.Database.Migrations
{
    /// <inheritdoc />
    public partial class NoteVersionOfAnswers : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "course_version",
                schema: "progress",
                table: "placement_answers",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "course_version",
                schema: "progress",
                table: "answers",
                type: "integer",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "course_version",
                schema: "progress",
                table: "placement_answers");

            migrationBuilder.DropColumn(
                name: "course_version",
                schema: "progress",
                table: "answers");
        }
    }
}
