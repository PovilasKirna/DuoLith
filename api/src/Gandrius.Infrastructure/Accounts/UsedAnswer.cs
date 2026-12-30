namespace Gandrius.Infrastructure.Accounts;

/// <summary>An answer that nobody can use again, although it would still be right.</summary>
internal sealed class UsedAnswer
{
    /// <summary>It says nothing about a person.</summary>
    public required byte[] Hash { get; init; }

    public required DateTimeOffset UsedAt { get; init; }
}
