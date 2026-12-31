using Gandrius.Application.Checks;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Gandrius.Infrastructure.Checks;

/// <summary>
/// The migration adds what a model can't say: rows can only be added. Neither table points to the account or the line,
/// because a check outlives both.
/// </summary>
internal sealed class CheckTables : IEntityTypeConfiguration<StoredCheck>, IEntityTypeConfiguration<TakenBackCheck>
{
    private const string Schema = "course";

    public void Configure(EntityTypeBuilder<StoredCheck> builder)
    {
        builder.ToTable("checks", Schema);
        builder.Property(check => check.Id).ValueGeneratedNever();
        builder.Property(check => check.Number).UseIdentityAlwaysColumn();
        builder.Property(check => check.Subject).HasConversion<string>();
        builder.Property(check => check.Note).HasMaxLength(CheckNote.MaxLength);
        builder.HasIndex(check => check.Number).IsUnique();
    }

    public void Configure(EntityTypeBuilder<TakenBackCheck> builder)
    {
        builder.ToTable("checks_taken_back", Schema);
        builder.HasKey(row => new { row.CheckId, row.By });
    }
}
