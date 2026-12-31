using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Gandrius.Infrastructure.Database.Migrations
{
    /// <inheritdoc />
    public partial class AddCourseEditing : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "is_held",
                schema: "course",
                table: "lines",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "taken_out_at",
                schema: "course",
                table: "lines",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<uint>(
                name: "xmin",
                schema: "course",
                table: "lines",
                type: "xid",
                rowVersion: true,
                nullable: false,
                defaultValue: 0u);

            migrationBuilder.CreateTable(
                name: "source",
                schema: "course",
                columns: table => new
                {
                    id = table.Column<int>(type: "integer", nullable: false),
                    name = table.Column<string>(type: "text", nullable: false),
                    since = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_source", x => x.id);
                    table.CheckConstraint("ck_source_one_row", "id = 1");
                });

            migrationBuilder.InsertData(
                schema: "course",
                table: "source",
                columns: new[] { "id", "since", "name" },
                values: new object[] { 1, new DateTimeOffset(new DateTime(1970, 1, 1, 0, 0, 0, 0, DateTimeKind.Unspecified), new TimeSpan(0, 0, 0, 0, 0)), "Git" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "source",
                schema: "course");

            migrationBuilder.DropColumn(
                name: "is_held",
                schema: "course",
                table: "lines");

            migrationBuilder.DropColumn(
                name: "taken_out_at",
                schema: "course",
                table: "lines");

            migrationBuilder.DropColumn(
                name: "xmin",
                schema: "course",
                table: "lines");
        }
    }
}
