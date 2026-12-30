using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Gandrius.Infrastructure.Database.Migrations
{
    /// <inheritdoc />
    public partial class AddEmailCodes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "email_codes",
                schema: "accounts",
                columns: table => new
                {
                    browser_hash = table.Column<byte[]>(type: "bytea", nullable: false),
                    address_hash = table.Column<byte[]>(type: "bytea", nullable: false),
                    visitor_hash = table.Column<byte[]>(type: "bytea", nullable: false),
                    code_hash = table.Column<byte[]>(type: "bytea", nullable: false),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    wrong_tries = table.Column<int>(type: "integer", nullable: false),
                    ended_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_email_codes", x => x.browser_hash);
                });

            migrationBuilder.CreateIndex(
                name: "ix_email_codes_address_hash",
                schema: "accounts",
                table: "email_codes",
                column: "address_hash");

            migrationBuilder.CreateIndex(
                name: "ix_email_codes_created_at",
                schema: "accounts",
                table: "email_codes",
                column: "created_at");

            migrationBuilder.CreateIndex(
                name: "ix_email_codes_visitor_hash",
                schema: "accounts",
                table: "email_codes",
                column: "visitor_hash");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "email_codes",
                schema: "accounts");
        }
    }
}
