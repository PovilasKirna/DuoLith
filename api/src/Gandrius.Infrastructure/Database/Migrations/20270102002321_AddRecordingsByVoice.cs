using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Gandrius.Infrastructure.Database.Migrations
{
    /// <inheritdoc />
    public partial class AddRecordingsByVoice : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddUniqueConstraint(
                name: "ak_recordings_text_voice_hash",
                schema: "course",
                table: "recordings",
                columns: new[] { "text", "voice", "hash" });

            migrationBuilder.CreateTable(
                name: "spoken_by_voice",
                schema: "course",
                columns: table => new
                {
                    text = table.Column<string>(type: "text", nullable: false),
                    voice = table.Column<string>(type: "text", nullable: false),
                    hash = table.Column<string>(type: "text", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_spoken_by_voice", x => new { x.text, x.voice });
                    table.ForeignKey(
                        name: "fk_spoken_by_voice_recordings_text_voice_hash",
                        columns: x => new { x.text, x.voice, x.hash },
                        principalSchema: "course",
                        principalTable: "recordings",
                        principalColumns: new[] { "text", "voice", "hash" },
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "ix_spoken_by_voice_text_voice_hash",
                schema: "course",
                table: "spoken_by_voice",
                columns: new[] { "text", "voice", "hash" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "spoken_by_voice",
                schema: "course");

            migrationBuilder.DropUniqueConstraint(
                name: "ak_recordings_text_voice_hash",
                schema: "course",
                table: "recordings");
        }
    }
}
