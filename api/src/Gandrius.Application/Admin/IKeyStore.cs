using Gandrius.Application.Progress;

namespace Gandrius.Application.Admin;

/// <summary>
/// The keys for Claude. One works until its time is over, someone ends it, or its owner gets another role or is signed out
/// everywhere.
/// </summary>
public interface IKeyStore
{
    /// <summary>Those that work now, the newest first.</summary>
    Task<IReadOnlyList<MadeKey>> ListAsync(DateTimeOffset now, CancellationToken cancellationToken);

    /// <param name="owner">As their cookie has them. If they were signed out in the meantime, the key never works.</param>
    /// <returns>Null when they no longer have a role that can have keys.</returns>
    Task<MadeKey?> AddAsync(
        RememberedLearner owner, KeyName name, ClaudeKey key, DateTimeOffset now, CancellationToken cancellationToken);

    /// <summary>Does nothing when it has ended already.</summary>
    Task EndAsync(Guid id, DateTimeOffset now, CancellationToken cancellationToken);

    /// <summary>Who it lets in. It also counts as used then.</summary>
    /// <returns>Null when the key doesn't work, without saying why.</returns>
    Task<KeyHolder?> UseAsync(ClaudeKey key, DateTimeOffset now, CancellationToken cancellationToken);
}

/// <summary>A key as the panel shows it. What opens the door isn't in it, because nobody has that any more.</summary>
/// <param name="Owner">The name of whoever made it.</param>
public sealed record MadeKey(
    Guid Id, string Name, string Owner, DateTimeOffset MadeAt, DateTimeOffset? LastUsedAt, DateTimeOffset EndsAt);

/// <param name="Member">In whose name Claude works.</param>
public sealed record KeyHolder(Guid KeyId, Member Member);
