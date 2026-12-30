namespace Gandrius.Infrastructure.Accounts;

/// <summary>
/// A question that was answered. It stays until its cookie has ended, because someone can have kept that and the answer.
/// </summary>
internal sealed class UsedPasskeyQuestion
{
    /// <summary>Of the state, which is different for each question. It says nothing about a person.</summary>
    public required byte[] Hash { get; init; }

    public required DateTimeOffset UsedAt { get; init; }
}
