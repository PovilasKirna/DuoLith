using Gandrius.Application.Checks;

namespace Gandrius.Infrastructure.Checks;

/// <summary>One check, as it was made. The database refuses to change or remove it.</summary>
internal sealed class StoredCheck
{
    public required Guid Id { get; init; }

    /// <summary>Goes up with each one, for two with the same time.</summary>
    public long Number { get; init; }

    public required string LineId { get; init; }

    public required CheckSubject Subject { get; init; }

    public required string Hash { get; init; }

    public required bool IsRight { get; init; }

    public string? Note { get; init; }

    public required Guid By { get; init; }

    /// <summary>When it was said, not when it arrived.</summary>
    public required DateTimeOffset At { get; init; }

    public static StoredCheck From(Check check, Guid by) => new()
    {
        Id = check.Id,
        LineId = check.LineId,
        Subject = check.Subject,
        Hash = check.Hash,
        IsRight = check.IsRight,
        Note = check.Note?.Value,
        By = by,
        At = check.At.ToUniversalTime(),
    };

    public Check ToCheck() => new(
        Id, LineId, Subject, Hash, IsRight, CheckNote.TryRead(Note, out var note) ? note : null, At);
}

/// <summary>A check that somebody took back. It only counts when it was their own.</summary>
internal sealed record TakenBackCheck(Guid CheckId, Guid By, DateTimeOffset At);
