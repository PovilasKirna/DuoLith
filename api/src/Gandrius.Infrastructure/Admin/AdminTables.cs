using Gandrius.Application.Admin;
using Gandrius.Infrastructure.Progress;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Gandrius.Infrastructure.Admin;

/// <summary>
/// Who may do what in the admin panel, and what they did. The migration adds what a model can't say: rows of the history
/// can only be added.
/// </summary>
internal sealed class AdminTables :
    IEntityTypeConfiguration<StoredMember>, IEntityTypeConfiguration<StoredChange>, IEntityTypeConfiguration<StoredKey>
{
    private const string Schema = "admin";

    public void Configure(EntityTypeBuilder<StoredMember> builder)
    {
        builder.ToTable("members", Schema);
        builder.HasKey(member => member.LearnerId);
        builder.Property(member => member.Name).HasMaxLength(MemberName.MaxLength);
        builder.Property(member => member.Role).HasConversion<string>();
        builder.HasOne<Learner>().WithOne().HasForeignKey<StoredMember>(member => member.LearnerId)
            .OnDelete(DeleteBehavior.Restrict);
    }

    public void Configure(EntityTypeBuilder<StoredChange> builder)
    {
        builder.ToTable("changes", Schema);
        builder.Property(change => change.Kind).HasConversion<string>();
        builder.Property(change => change.Before).HasColumnType("jsonb");
        builder.Property(change => change.After).HasColumnType("jsonb");
        builder.HasIndex(change => change.At);
        builder.HasIndex(change => change.Subject);
    }

    public void Configure(EntityTypeBuilder<StoredKey> builder)
    {
        builder.ToTable("keys", Schema);
        builder.Property(key => key.Id).ValueGeneratedNever();
        builder.Property(key => key.Name).HasMaxLength(KeyName.MaxLength);
        builder.HasIndex(key => key.Hash).IsUnique();
        // The version from before keys can still erase someone, and doesn't know that they have any.
        builder.HasOne<StoredMember>().WithMany().HasForeignKey(key => key.LearnerId).OnDelete(DeleteBehavior.Cascade);
    }
}
