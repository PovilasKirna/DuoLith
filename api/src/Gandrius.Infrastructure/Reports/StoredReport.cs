using Gandrius.Application.Reports;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Gandrius.Infrastructure.Reports;

internal sealed record StoredReport(
    Guid Id,
    string ItemId,
    string Exercise,
    ReportedProblem Problem,
    int CourseVersion,
    Guid? AnswerId,
    DateTimeOffset ReportedAt);

/// <summary>
/// It doesn't belong to a learner. Erasing one only empties the id of the answer. That id has no foreign key, because the
/// answer can arrive after the report.
/// </summary>
internal sealed class ReportTable : IEntityTypeConfiguration<StoredReport>
{
    public void Configure(EntityTypeBuilder<StoredReport> builder)
    {
        builder.ToTable("reports", "progress");
        builder.Property(report => report.Id).ValueGeneratedNever();
        builder.Property(report => report.Problem).HasConversion<string>();
    }
}
