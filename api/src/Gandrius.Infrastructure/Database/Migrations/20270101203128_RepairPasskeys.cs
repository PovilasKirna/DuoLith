using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Gandrius.Infrastructure.Database.Migrations
{
    /// <inheritdoc />
    public partial class RepairPasskeys : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Whoever has such a passkey could neither see, add nor remove one. See PasskeyStore.AddAsync.
            migrationBuilder.Sql(
                """
                UPDATE accounts.passkeys SET data = jsonb_set(data, '{Transports}', '[]')
                WHERE data -> 'Transports' = 'null'
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // The version before can read the repaired ones too.
        }
    }
}
