using System.Text.Json;
using Gandrius.Application.Admin;

namespace Gandrius.Infrastructure.Admin;

/// <summary>Someone who has or had a role.</summary>
internal sealed class StoredMember
{
    public required Guid LearnerId { get; init; }

    public required string Name { get; set; }

    /// <summary>Null once it was taken away. The history still needs the name then.</summary>
    public required Role? Role { get; set; }

    /// <summary>When they got this role, or lost it.</summary>
    public required DateTimeOffset Since { get; set; }

    /// <summary>Who gave or took it. Null for a command.</summary>
    public required Guid? GivenBy { get; set; }

    public DateTimeOffset? LastHereAt { get; init; }
}

/// <summary>One row of the history. It never has a name or an address in it, so that erasing someone still erases them.</summary>
/// <param name="By">Whose account it was, or null for a command.</param>
/// <param name="Subject">What was changed: an account, a line, or a text.</param>
/// <param name="Before">As JSON. Null when there was nothing.</param>
/// <param name="After">As JSON. Null when nothing is left.</param>
internal sealed record StoredChange(
    long Id, DateTimeOffset At, Guid? By, ChangeKind Kind, string Subject, string? Before, string? After)
{
    public static StoredChange OfRole(DateTimeOffset at, Guid? by, Guid learnerId, Role? before, Role? after) => new(
        Id: 0,
        at.ToUniversalTime(),
        by,
        after is null ? ChangeKind.RoleTaken : ChangeKind.RoleGiven,
        learnerId.ToString(),
        JsonOf(before),
        JsonOf(after));

    public static StoredChange OfSignOut(DateTimeOffset at, Guid by, Guid learnerId) => new(
        Id: 0, at.ToUniversalTime(), by, ChangeKind.SignedOut, learnerId.ToString(), Before: null, After: null);

    /// <param name="before">The hash of the one that the text had. Null when it was silent.</param>
    public static StoredChange OfRecording(DateTimeOffset at, Guid by, string text, string? before, string after) => new(
        Id: 0,
        at.ToUniversalTime(),
        by,
        ChangeKind.RecordingChosen,
        text,
        before is null ? null : JsonSerializer.Serialize(new { hash = before }),
        JsonSerializer.Serialize(new { hash = after }));

    private static string? JsonOf(Role? role) =>
        role is null ? null : JsonSerializer.Serialize(new { role = role.ToString() });
}

/// <summary>The database keeps these names.</summary>
internal enum ChangeKind
{
    RoleGiven,
    RoleTaken,
    RecordingChosen,

    /// <summary>By an admin, on every device.</summary>
    SignedOut,
}
