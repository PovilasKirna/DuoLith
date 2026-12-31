using Gandrius.Application.Recordings;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Gandrius.Infrastructure.Recordings;

/// <summary>
/// The recordings, and which one each text plays. The migration adds what a model can't say: a recording can only be added.
/// </summary>
internal sealed class RecordingTables
    : IEntityTypeConfiguration<StoredRecording>, IEntityTypeConfiguration<SpokenRow>, IEntityTypeConfiguration<StoredOrder>
{
    private const string Schema = "course";

    public void Configure(EntityTypeBuilder<StoredRecording> builder)
    {
        builder.ToTable("recordings", Schema);
        builder.HasKey(recording => recording.Hash);
        builder.Property(recording => recording.Voice).HasConversion<string>();
        builder.Property(recording => recording.Way).HasConversion<string>();
    }

    public void Configure(EntityTypeBuilder<SpokenRow> builder)
    {
        builder.ToTable("spoken", Schema);
        builder.HasKey(spoken => spoken.Text);

        // With the text in it, no text can play the recording of another one.
        builder.HasOne<StoredRecording>().WithMany()
            .HasForeignKey(spoken => new { spoken.Text, spoken.Hash })
            .HasPrincipalKey(recording => new { recording.Text, recording.Hash })
            .OnDelete(DeleteBehavior.Restrict);
    }

    public void Configure(EntityTypeBuilder<StoredOrder> builder)
    {
        builder.ToTable("recording_orders", Schema);
        builder.Property(order => order.Id).ValueGeneratedNever();
        builder.Property(order => order.Voice).HasConversion<string>();
        builder.Property(order => order.Way).HasConversion<string>();
        builder.Property(order => order.Problem).HasConversion<string>();
        builder.Property(order => order.Reads).HasMaxLength(RecordingOrder.MaxLength);
        builder.HasOne<StoredRecording>().WithMany().HasForeignKey(order => order.Hash).OnDelete(DeleteBehavior.Restrict);
        builder.HasIndex(order => order.At);
    }
}
