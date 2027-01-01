using Gandrius.Application.Course;
using Gandrius.Domain.Course;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Gandrius.Infrastructure.Course;

/// <summary>
/// The tables of the draft and its releases. The first migration adds what a model can't say: ids of lines and topics
/// can't change, and neither can a release or the record of what was live.
/// </summary>
internal sealed class CourseTables :
    IEntityTypeConfiguration<Level>,
    IEntityTypeConfiguration<Topic>,
    IEntityTypeConfiguration<Line>,
    IEntityTypeConfiguration<DraftLexicon>,
    IEntityTypeConfiguration<Release>,
    IEntityTypeConfiguration<ReleaseActivation>,
    IEntityTypeConfiguration<StoredReleaseSource>,
    IEntityTypeConfiguration<StoredLineChange>,
    IEntityTypeConfiguration<StoredSource>
{
    private const string Schema = "course";

    public void Configure(EntityTypeBuilder<Level> builder)
    {
        builder.ToTable("levels", Schema);
        builder.HasKey(level => level.Number);
        builder.Property(level => level.Number).ValueGeneratedNever();
    }

    public void Configure(EntityTypeBuilder<Topic> builder)
    {
        builder.ToTable("topics", Schema);
        builder.HasKey(topic => topic.Id);
        builder.HasOne<Level>().WithMany().HasForeignKey(topic => topic.LevelNumber).OnDelete(DeleteBehavior.Restrict);
        builder.ComplexProperty(topic => topic.Description, description =>
        {
            description.Property(value => value.Name).HasColumnName("name");
            description.Property(value => value.Translation).HasColumnName("translation");
            description.Property(value => value.Grammar).HasColumnName("grammar");
            description.Property(value => value.Source).HasColumnName("source");
        });
        StoreAsJson(builder.Property(topic => topic.Lessons), "jsonb");
        StoreAsJson(builder.Property(topic => topic.Practice), "jsonb");
    }

    public void Configure(EntityTypeBuilder<Line> builder)
    {
        builder.ToTable("lines", Schema);
        builder.HasKey(line => line.Id);
        builder.HasOne<Topic>().WithMany().HasForeignKey(line => line.TopicId).OnDelete(DeleteBehavior.Restrict);
        builder.Property(line => line.IsHeld).HasDefaultValue(false);
        builder.Property(line => line.Edition).HasDefaultValue(0);

        // Postgres has one for each row, so there's no column for it.
        builder.Property(line => line.Version).IsRowVersion();
        StoreAsJson(builder.Property(line => line.Content), "jsonb");
    }

    public void Configure(EntityTypeBuilder<DraftLexicon> builder)
    {
        builder.ToTable("lexicon", Schema, table => table.HasCheckConstraint("ck_lexicon_one_row", "id = 1"));
        builder.Property(row => row.Id).ValueGeneratedNever();

        // Unlike jsonb, json keeps the order of the words.
        StoreAsJson(builder.Property(row => row.Lexicon), "json").HasColumnName("content");
    }

    public void Configure(EntityTypeBuilder<Release> builder)
    {
        builder.ToTable("releases", Schema);
        builder.HasKey(release => release.Number);
        builder.Property(release => release.Number).ValueGeneratedNever();

        // Unlike jsonb, json keeps the text as written, so the hash can always be checked against it.
        StoreAsJson(builder.Property(release => release.Course), "json").HasColumnName("content");
    }

    public void Configure(EntityTypeBuilder<ReleaseActivation> builder)
    {
        builder.ToTable("release_activations", Schema);
        builder.HasOne<Release>().WithMany().HasForeignKey(activation => activation.ReleaseNumber)
            .OnDelete(DeleteBehavior.Restrict);
    }

    public void Configure(EntityTypeBuilder<StoredReleaseSource> builder)
    {
        builder.ToTable("release_sources", Schema);
        builder.HasKey(row => row.ReleaseNumber);
        builder.Property(row => row.ReleaseNumber).ValueGeneratedNever();
        builder.HasOne<Release>().WithOne().HasForeignKey<StoredReleaseSource>(row => row.ReleaseNumber)
            .OnDelete(DeleteBehavior.Restrict);
        builder.Property(row => row.Note).HasMaxLength(200);

        // Unlike jsonb, json keeps the order of the words.
        StoreAsJson(builder.Property(row => row.Source), "json").HasColumnName("content");
    }

    public void Configure(EntityTypeBuilder<StoredLineChange> builder)
    {
        builder.ToTable("line_changes", Schema);
        builder.HasKey(row => new { row.LineId, row.ReleaseNumber });
        builder.HasOne<Release>().WithMany().HasForeignKey(row => row.ReleaseNumber).OnDelete(DeleteBehavior.Restrict);
    }

    public void Configure(EntityTypeBuilder<StoredSource> builder)
    {
        builder.ToTable("source", Schema, table => table.HasCheckConstraint("ck_source_one_row", "id = 1"));
        builder.Property(row => row.Id).ValueGeneratedNever();
        builder.Property(row => row.Source).HasColumnName("name").HasConversion<string>();
        builder.HasData(new StoredSource { Id = 1, Source = CourseSource.Git, Since = DateTimeOffset.UnixEpoch });
    }

    private static PropertyBuilder<T> StoreAsJson<T>(PropertyBuilder<T> property, string columnType) =>
        property.HasColumnType(columnType).HasConversion(
            value => CourseJson.Write(value),
            json => CourseJson.Read<T>(json),
            new ValueComparer<T>(
                (left, right) => CourseJson.Write(left) == CourseJson.Write(right),
                value => CourseJson.Write(value).GetHashCode(StringComparison.Ordinal),
                value => value));
}
