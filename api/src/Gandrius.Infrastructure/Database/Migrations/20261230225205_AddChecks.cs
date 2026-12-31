using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace Gandrius.Infrastructure.Database.Migrations
{
    /// <inheritdoc />
    public partial class AddChecks : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "checks",
                schema: "course",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    number = table.Column<long>(type: "bigint", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityAlwaysColumn),
                    line_id = table.Column<string>(type: "text", nullable: false),
                    subject = table.Column<string>(type: "text", nullable: false),
                    hash = table.Column<string>(type: "text", nullable: false),
                    is_right = table.Column<bool>(type: "boolean", nullable: false),
                    note = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: true),
                    by = table.Column<Guid>(type: "uuid", nullable: false),
                    at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_checks", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "checks_taken_back",
                schema: "course",
                columns: table => new
                {
                    check_id = table.Column<Guid>(type: "uuid", nullable: false),
                    by = table.Column<Guid>(type: "uuid", nullable: false),
                    at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_checks_taken_back", x => new { x.check_id, x.by });
                });

            migrationBuilder.CreateIndex(
                name: "ix_checks_number",
                schema: "course",
                table: "checks",
                column: "number",
                unique: true);

            migrationBuilder.Sql(
                """
                CREATE TRIGGER checks_only_grow BEFORE UPDATE OR DELETE OR TRUNCATE ON course.checks
                    FOR EACH STATEMENT EXECUTE FUNCTION course.refuse_change();
                CREATE TRIGGER checks_taken_back_only_grow
                    BEFORE UPDATE OR DELETE OR TRUNCATE ON course.checks_taken_back
                    FOR EACH STATEMENT EXECUTE FUNCTION course.refuse_change();
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "checks",
                schema: "course");

            migrationBuilder.DropTable(
                name: "checks_taken_back",
                schema: "course");
        }
    }
}
