using Gandrius.Application.Emails;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Gandrius.Infrastructure.Email;

/// <summary>How often something happened with one email on one day (UTC).</summary>
internal sealed record EmailCount(string Email, EmailEvent What, DateOnly Day, int Times);

/// <summary>It belongs to nobody, so nothing has to go when an account is erased.</summary>
internal sealed class EmailCountTable : IEntityTypeConfiguration<EmailCount>
{
    public void Configure(EntityTypeBuilder<EmailCount> builder)
    {
        builder.ToTable("email_counts", "accounts");
        builder.HasKey(count => new { count.Email, count.What, count.Day });
        builder.Property(count => count.What).HasConversion<string>();
    }
}
