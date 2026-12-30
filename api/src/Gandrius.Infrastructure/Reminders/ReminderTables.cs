using Gandrius.Infrastructure.Accounts;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Gandrius.Infrastructure.Reminders;

/// <summary>Both belong to an account, and go when it's erased.</summary>
internal sealed class ReminderTables : IEntityTypeConfiguration<StoredEmailChoices>, IEntityTypeConfiguration<SentEmail>
{
    private const string Schema = "accounts";

    public void Configure(EntityTypeBuilder<StoredEmailChoices> builder)
    {
        builder.ToTable("email_choices", Schema);
        builder.HasKey(choices => choices.UserId);
        builder.HasIndex(choices => choices.OffKey).IsUnique();
        builder.HasOne<Account>().WithOne().HasForeignKey<StoredEmailChoices>(choices => choices.UserId)
            .OnDelete(DeleteBehavior.Cascade);
    }

    public void Configure(EntityTypeBuilder<SentEmail> builder)
    {
        builder.ToTable("sent_emails", Schema);
        builder.HasKey(email => new { email.UserId, email.Kind, email.Day });
        builder.Property(email => email.Kind).HasConversion<string>();
        builder.HasOne<Account>().WithMany().HasForeignKey(email => email.UserId).OnDelete(DeleteBehavior.Cascade);
    }
}
