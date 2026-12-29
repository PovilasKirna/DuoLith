using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace Gandrius.Infrastructure.Database.Migrations
{
    /// <inheritdoc />
    public partial class CreateCourse : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.EnsureSchema(
                name: "course");

            migrationBuilder.CreateTable(
                name: "levels",
                schema: "course",
                columns: table => new
                {
                    number = table.Column<int>(type: "integer", nullable: false),
                    name = table.Column<string>(type: "text", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_levels", x => x.number);
                });

            migrationBuilder.CreateTable(
                name: "lexicon",
                schema: "course",
                columns: table => new
                {
                    id = table.Column<int>(type: "integer", nullable: false),
                    content = table.Column<string>(type: "jsonb", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_lexicon", x => x.id);
                    table.CheckConstraint("ck_lexicon_one_row", "id = 1");
                });

            migrationBuilder.CreateTable(
                name: "releases",
                schema: "course",
                columns: table => new
                {
                    number = table.Column<int>(type: "integer", nullable: false),
                    released_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    content_hash = table.Column<string>(type: "text", nullable: false),
                    content = table.Column<string>(type: "json", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_releases", x => x.number);
                });

            migrationBuilder.CreateTable(
                name: "topics",
                schema: "course",
                columns: table => new
                {
                    id = table.Column<string>(type: "text", nullable: false),
                    level_number = table.Column<int>(type: "integer", nullable: false),
                    position = table.Column<int>(type: "integer", nullable: false),
                    lessons = table.Column<string>(type: "jsonb", nullable: false),
                    grammar = table.Column<string>(type: "text", nullable: false),
                    name = table.Column<string>(type: "text", nullable: false),
                    source = table.Column<string>(type: "text", nullable: false),
                    translation = table.Column<string>(type: "text", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_topics", x => x.id);
                    table.ForeignKey(
                        name: "fk_topics_levels_level_number",
                        column: x => x.level_number,
                        principalSchema: "course",
                        principalTable: "levels",
                        principalColumn: "number",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "release_activations",
                schema: "course",
                columns: table => new
                {
                    id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    release_number = table.Column<int>(type: "integer", nullable: false),
                    activated_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_release_activations", x => x.id);
                    table.ForeignKey(
                        name: "fk_release_activations_releases_release_number",
                        column: x => x.release_number,
                        principalSchema: "course",
                        principalTable: "releases",
                        principalColumn: "number",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "lines",
                schema: "course",
                columns: table => new
                {
                    id = table.Column<string>(type: "text", nullable: false),
                    topic_id = table.Column<string>(type: "text", nullable: false),
                    position = table.Column<int>(type: "integer", nullable: false),
                    content = table.Column<string>(type: "jsonb", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_lines", x => x.id);
                    table.ForeignKey(
                        name: "fk_lines_topics_topic_id",
                        column: x => x.topic_id,
                        principalSchema: "course",
                        principalTable: "topics",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "ix_lines_topic_id",
                schema: "course",
                table: "lines",
                column: "topic_id");

            migrationBuilder.CreateIndex(
                name: "ix_release_activations_release_number",
                schema: "course",
                table: "release_activations",
                column: "release_number");

            migrationBuilder.CreateIndex(
                name: "ix_topics_level_number",
                schema: "course",
                table: "topics",
                column: "level_number");

            // Progress is stored under these ids. EF never changes a key, but SQL written by hand could.
            migrationBuilder.Sql(
                """
                CREATE FUNCTION course.refuse_new_id() RETURNS trigger LANGUAGE plpgsql AS $$
                BEGIN
                    RAISE EXCEPTION 'The id % in course.% can''t change', OLD.id, TG_TABLE_NAME
                        USING ERRCODE = 'integrity_constraint_violation';
                END $$;

                CREATE TRIGGER lines_keep_id BEFORE UPDATE ON course.lines
                    FOR EACH ROW WHEN (OLD.id <> NEW.id) EXECUTE FUNCTION course.refuse_new_id();
                CREATE TRIGGER topics_keep_id BEFORE UPDATE ON course.topics
                    FOR EACH ROW WHEN (OLD.id <> NEW.id) EXECUTE FUNCTION course.refuse_new_id();

                CREATE FUNCTION course.refuse_change() RETURNS trigger LANGUAGE plpgsql AS $$
                BEGIN
                    RAISE EXCEPTION 'Rows of course.% can only be added', TG_TABLE_NAME
                        USING ERRCODE = 'integrity_constraint_violation';
                END $$;

                CREATE TRIGGER releases_only_grow BEFORE UPDATE OR DELETE OR TRUNCATE ON course.releases
                    FOR EACH STATEMENT EXECUTE FUNCTION course.refuse_change();
                CREATE TRIGGER release_activations_only_grow
                    BEFORE UPDATE OR DELETE OR TRUNCATE ON course.release_activations
                    FOR EACH STATEMENT EXECUTE FUNCTION course.refuse_change();
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "lexicon",
                schema: "course");

            migrationBuilder.DropTable(
                name: "lines",
                schema: "course");

            migrationBuilder.DropTable(
                name: "release_activations",
                schema: "course");

            migrationBuilder.DropTable(
                name: "topics",
                schema: "course");

            migrationBuilder.DropTable(
                name: "releases",
                schema: "course");

            migrationBuilder.DropTable(
                name: "levels",
                schema: "course");

            migrationBuilder.Sql("DROP FUNCTION course.refuse_new_id(); DROP FUNCTION course.refuse_change();");
        }
    }
}
