using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Gandrius.Infrastructure.Database.Migrations
{
    /// <inheritdoc />
    public partial class AddRecordingOrders : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "recording_orders",
                schema: "course",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    text = table.Column<string>(type: "text", nullable: false),
                    voice = table.Column<string>(type: "text", nullable: false),
                    way = table.Column<string>(type: "text", nullable: false),
                    reads = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    by = table.Column<Guid>(type: "uuid", nullable: false),
                    at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    credits = table.Column<int>(type: "integer", nullable: false),
                    finished_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    hash = table.Column<string>(type: "text", nullable: true),
                    problem = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_recording_orders", x => x.id);
                    table.ForeignKey(
                        name: "fk_recording_orders_recordings_hash",
                        column: x => x.hash,
                        principalSchema: "course",
                        principalTable: "recordings",
                        principalColumn: "hash",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "ix_recording_orders_at",
                schema: "course",
                table: "recording_orders",
                column: "at");

            migrationBuilder.CreateIndex(
                name: "ix_recording_orders_hash",
                schema: "course",
                table: "recording_orders",
                column: "hash");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "recording_orders",
                schema: "course");
        }
    }
}
