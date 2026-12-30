using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Gandrius.Infrastructure.Database.Migrations
{
    /// <inheritdoc />
    public partial class UseAnswersOnce : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.RenameTable(
                name: "used_passkey_questions", schema: "accounts", newName: "used_answers", newSchema: "accounts");
            migrationBuilder.Sql("ALTER INDEX accounts.pk_used_passkey_questions RENAME TO pk_used_answers");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("ALTER INDEX accounts.pk_used_answers RENAME TO pk_used_passkey_questions");
            migrationBuilder.RenameTable(
                name: "used_answers", schema: "accounts", newName: "used_passkey_questions", newSchema: "accounts");
        }
    }
}
