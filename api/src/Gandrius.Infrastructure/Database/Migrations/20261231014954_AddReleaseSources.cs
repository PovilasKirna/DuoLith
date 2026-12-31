using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Gandrius.Infrastructure.Database.Migrations
{
    /// <inheritdoc />
    public partial class AddReleaseSources : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "activated_by",
                schema: "course",
                table: "release_activations",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "line_changes",
                schema: "course",
                columns: table => new
                {
                    line_id = table.Column<string>(type: "text", nullable: false),
                    release_number = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_line_changes", x => new { x.line_id, x.release_number });
                    table.ForeignKey(
                        name: "fk_line_changes_releases_release_number",
                        column: x => x.release_number,
                        principalSchema: "course",
                        principalTable: "releases",
                        principalColumn: "number",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "release_sources",
                schema: "course",
                columns: table => new
                {
                    release_number = table.Column<int>(type: "integer", nullable: false),
                    content = table.Column<string>(type: "json", nullable: false),
                    note = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_release_sources", x => x.release_number);
                    table.ForeignKey(
                        name: "fk_release_sources_releases_release_number",
                        column: x => x.release_number,
                        principalSchema: "course",
                        principalTable: "releases",
                        principalColumn: "number",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "ix_line_changes_release_number",
                schema: "course",
                table: "line_changes",
                column: "release_number");

            migrationBuilder.Sql(
                """
                CREATE TRIGGER release_sources_only_grow BEFORE UPDATE OR DELETE OR TRUNCATE ON course.release_sources
                    FOR EACH STATEMENT EXECUTE FUNCTION course.refuse_change();
                CREATE TRIGGER line_changes_only_grow BEFORE UPDATE OR DELETE OR TRUNCATE ON course.line_changes
                    FOR EACH STATEMENT EXECUTE FUNCTION course.refuse_change();
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "line_changes",
                schema: "course");

            migrationBuilder.DropTable(
                name: "release_sources",
                schema: "course");

            migrationBuilder.DropColumn(
                name: "activated_by",
                schema: "course",
                table: "release_activations");
        }
    }
}
