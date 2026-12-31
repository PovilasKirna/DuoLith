using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Gandrius.Infrastructure.Answers;

/// <summary>What someone said about a wrong answer. Without a link to the line or the account, because it outlives both.</summary>
/// <param name="lineId">The line that it was given to.</param>
/// <param name="key">What all ways to write this answer have in common.</param>
internal sealed class StoredAnswerDecision(string lineId, string key)
{
    public string LineId { get; } = lineId;

    public string Key { get; } = key;

    public required string Given { get; set; }

    public required bool IsAccepted { get; set; }

    public required Guid By { get; set; }

    public required DateTimeOffset At { get; set; }
}

internal sealed class AnswerDecisionTable : IEntityTypeConfiguration<StoredAnswerDecision>
{
    public void Configure(EntityTypeBuilder<StoredAnswerDecision> builder)
    {
        builder.ToTable("answer_decisions", "course");
        builder.HasKey(row => new { row.LineId, row.Key });
    }
}
