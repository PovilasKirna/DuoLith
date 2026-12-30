using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Gandrius.Infrastructure.Database.Migrations
{
    /// <inheritdoc />
    public partial class AddRecordings : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "recordings",
                schema: "course",
                columns: table => new
                {
                    hash = table.Column<string>(type: "text", nullable: false),
                    text = table.Column<string>(type: "text", nullable: false),
                    voice = table.Column<string>(type: "text", nullable: false),
                    way = table.Column<string>(type: "text", nullable: false),
                    number = table.Column<int>(type: "integer", nullable: true),
                    says = table.Column<string>(type: "text", nullable: true),
                    meaning = table.Column<string>(type: "text", nullable: true),
                    added_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_recordings", x => x.hash);
                    table.UniqueConstraint("ak_recordings_text_hash", x => new { x.text, x.hash });
                });

            migrationBuilder.CreateTable(
                name: "spoken",
                schema: "course",
                columns: table => new
                {
                    text = table.Column<string>(type: "text", nullable: false),
                    hash = table.Column<string>(type: "text", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_spoken", x => x.text);
                    table.ForeignKey(
                        name: "fk_spoken_recordings_text_hash",
                        columns: x => new { x.text, x.hash },
                        principalSchema: "course",
                        principalTable: "recordings",
                        principalColumns: new[] { "text", "hash" },
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "ix_spoken_text_hash",
                schema: "course",
                table: "spoken",
                columns: new[] { "text", "hash" });

            migrationBuilder.Sql(
                """
                CREATE TRIGGER recordings_only_grow BEFORE UPDATE OR DELETE OR TRUNCATE ON course.recordings
                    FOR EACH STATEMENT EXECUTE FUNCTION course.refuse_change();
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "spoken",
                schema: "course");

            migrationBuilder.DropTable(
                name: "recordings",
                schema: "course");
        }
    }
}
