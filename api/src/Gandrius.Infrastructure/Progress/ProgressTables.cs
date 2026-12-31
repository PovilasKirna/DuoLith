using System.Linq.Expressions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Gandrius.Infrastructure.Progress;

/// <summary>
/// Every table but the first belongs to a learner. Learners are never removed, only marked as deleted, and the database
/// refuses to remove one with anything saved for them, but for known words alone. Item and lesson ids don't refer to the
/// course, because progress outlives the lines and lessons that leave it.
/// </summary>
internal sealed class ProgressTables :
    IEntityTypeConfiguration<Learner>,
    IEntityTypeConfiguration<StoredAnswer>,
    IEntityTypeConfiguration<StoredPlacementAnswer>,
    IEntityTypeConfiguration<StoredLesson>,
    IEntityTypeConfiguration<StoredKnownChange>,
    IEntityTypeConfiguration<StoredSettings>,
    IEntityTypeConfiguration<StoredImport>,
    IEntityTypeConfiguration<StoredMemory>,
    IEntityTypeConfiguration<LessonDone>,
    IEntityTypeConfiguration<StepParts>,
    IEntityTypeConfiguration<DailyXp>
{
    private const string Schema = "progress";

    public void Configure(EntityTypeBuilder<Learner> builder)
    {
        builder.ToTable("learners", Schema);
        builder.Property(learner => learner.Id).ValueGeneratedNever();
        builder.HasIndex(learner => learner.GuestKeyHash).IsUnique();
        // To find who to mark. The ones who already are only get more.
        builder.HasIndex(learner => learner.LastSeenAt).HasFilter("deleted_at IS NULL");
        builder.HasOne<Learner>().WithMany().HasForeignKey(learner => learner.JoinedId).OnDelete(DeleteBehavior.Restrict);
    }

    // Event ids come from browsers. They're only unique for one learner, so nobody can take an id from someone else.
    public void Configure(EntityTypeBuilder<StoredAnswer> builder) =>
        BelongsToLearner(builder, "answers", answer => new { answer.LearnerId, answer.EventId });

    public void Configure(EntityTypeBuilder<StoredPlacementAnswer> builder) =>
        BelongsToLearner(builder, "placement_answers", answer => new { answer.LearnerId, answer.EventId });

    public void Configure(EntityTypeBuilder<StoredLesson> builder)
    {
        BelongsToLearner(builder, "finished_lessons", lesson => new { lesson.LearnerId, lesson.EventId });
        // While a new version is going live, the one before it still adds rows, without this.
        builder.Property(lesson => lesson.IsHard).HasDefaultValue(false);
    }

    public void Configure(EntityTypeBuilder<StoredKnownChange> builder) =>
        BelongsToLearner(
            builder,
            "known_changes",
            change => new { change.LearnerId, change.EventId },
            // After going back to the version from before this table, someone can still be erased.
            DeleteBehavior.Cascade);

    public void Configure(EntityTypeBuilder<StoredSettings> builder) =>
        BelongsToLearner(builder, "settings_changes", change => new { change.LearnerId, change.EventId });

    // One for each learner, and one for each guest who joined them.
    public void Configure(EntityTypeBuilder<StoredImport> builder)
    {
        BelongsToLearner(builder, "imports", import => new { import.LearnerId, import.ImportId });
        builder.Property(import => import.Progress).HasColumnType("jsonb");
    }

    public void Configure(EntityTypeBuilder<StoredMemory> builder) =>
        BelongsToLearner(builder, "item_memory", memory => new { memory.LearnerId, memory.ItemId });

    public void Configure(EntityTypeBuilder<LessonDone> builder) =>
        BelongsToLearner(builder, "lessons_done", lesson => new { lesson.LearnerId, lesson.LessonId });

    public void Configure(EntityTypeBuilder<StepParts> builder) =>
        BelongsToLearner(builder, "step_parts", step => new { step.LearnerId, step.LessonId });

    public void Configure(EntityTypeBuilder<DailyXp> builder) =>
        BelongsToLearner(builder, "daily_xp", xp => new { xp.LearnerId, xp.Day });

    private static void BelongsToLearner<T>(
        EntityTypeBuilder<T> builder,
        string table,
        Expression<Func<T, object?>> key,
        DeleteBehavior onDelete = DeleteBehavior.Restrict)
        where T : class
    {
        builder.ToTable(table, Schema);
        builder.HasKey(key);
        builder.HasOne<Learner>().WithMany().HasForeignKey("LearnerId").OnDelete(onDelete);
    }
}
