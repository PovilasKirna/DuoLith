using Gandrius.Infrastructure.Progress;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Gandrius.Infrastructure.Accounts;

/// <summary>Identity's tables, with the names that the others have too.</summary>
internal sealed class AccountTables :
    IEntityTypeConfiguration<Account>,
    IEntityTypeConfiguration<IdentityUserLogin<Guid>>,
    IEntityTypeConfiguration<IdentityUserPasskey<Guid>>,
    IEntityTypeConfiguration<IdentityUserToken<Guid>>,
    IEntityTypeConfiguration<IdentityUserClaim<Guid>>,
    IEntityTypeConfiguration<EndedGuestKey>,
    IEntityTypeConfiguration<EmailCode>,
    IEntityTypeConfiguration<UsedAnswer>
{
    private const string Schema = "accounts";

    /// <summary>The longest an email address can be is 254. By default, only 128 fit in a login.</summary>
    public static void Configure(StoreOptions options) =>
        (options.SchemaVersion, options.MaxLengthForKeys) = (IdentitySchemaVersions.Version3, 256);

    public void Configure(EntityTypeBuilder<Account> builder)
    {
        builder.ToTable("users", Schema);
        builder.Property(account => account.Id).ValueGeneratedNever();
        builder.HasIndex(account => account.NormalizedUserName).HasDatabaseName("ix_users_normalized_user_name").IsUnique();
        builder.HasIndex(account => account.NormalizedEmail).HasDatabaseName("ix_users_normalized_email");
        builder.HasOne<Learner>().WithOne().HasForeignKey<Account>(account => account.LearnerId)
            .OnDelete(DeleteBehavior.Restrict);
    }

    public void Configure(EntityTypeBuilder<IdentityUserLogin<Guid>> builder) => builder.ToTable("logins", Schema);

    public void Configure(EntityTypeBuilder<IdentityUserPasskey<Guid>> builder) => builder.ToTable("passkeys", Schema);

    public void Configure(EntityTypeBuilder<IdentityUserToken<Guid>> builder) => builder.ToTable("tokens", Schema);

    public void Configure(EntityTypeBuilder<IdentityUserClaim<Guid>> builder) => builder.ToTable("claims", Schema);

    public void Configure(EntityTypeBuilder<EndedGuestKey> builder)
    {
        builder.ToTable("ended_guest_keys", Schema);
        builder.HasKey(key => key.Hash);
        builder.HasOne<Learner>().WithMany().HasForeignKey(key => key.LearnerId).OnDelete(DeleteBehavior.Restrict);
    }

    public void Configure(EntityTypeBuilder<EmailCode> builder)
    {
        builder.ToTable("email_codes", Schema);
        builder.HasKey(code => code.BrowserHash);
        builder.HasIndex(code => code.AddressHash);
        builder.HasIndex(code => code.VisitorHash);
        builder.HasIndex(code => code.CreatedAt);
    }

    public void Configure(EntityTypeBuilder<UsedAnswer> builder)
    {
        // It began with only passkeys. The API before a release still reads it by this name, see ADR 0013.
        builder.ToTable("used_passkey_questions", Schema);
        builder.HasKey(answer => answer.Hash);
    }
}
