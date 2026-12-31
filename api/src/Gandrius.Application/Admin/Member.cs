using System.Diagnostics.CodeAnalysis;

namespace Gandrius.Application.Admin;

/// <summary>Someone with a role in the admin panel.</summary>
/// <param name="LearnerId">Whose account it is.</param>
public sealed record Member(Guid LearnerId, MemberName Name, Role Role)
{
    public bool May(Right right) => Rights.Of(Role).Contains(right);
}

/// <summary>What the others see, such as "Ona". Editors don't see each other's addresses.</summary>
public sealed record MemberName
{
    public const int MaxLength = 40;

    private MemberName(string value) => Value = value;

    public string Value { get; }

    public static bool TryRead(string? text, [NotNullWhen(true)] out MemberName? name)
    {
        var trimmed = text?.Trim();
        name = trimmed is { Length: > 0 and <= MaxLength } && !trimmed.Any(char.IsControl) ? new MemberName(trimmed) : null;
        return name is not null;
    }

    public override string ToString() => Value;
}
