namespace Gandrius.Application.Admin;

/// <summary>One thing that someone may do in the admin panel. Each endpoint there asks for one.</summary>
public enum Right
{
    /// <summary>Say whether a text or a recording is right.</summary>
    CheckLines,

    /// <summary>Spend credits on new recordings, and choose which one learners hear.</summary>
    MakeRecordings,

    EditCourse,

    /// <summary>Accept an answer that was marked as wrong, or not.</summary>
    DecideAnswers,

    SeeInsights,

    Release,

    /// <summary>See accounts with their addresses, and give or take roles.</summary>
    ManagePeople,

    SeeHistory,

    /// <summary>Make and end the keys with which Claude works on the course.</summary>
    UseClaude,
}

public static class Rights
{
    private static readonly IReadOnlyList<Right> Editor =
        [Right.CheckLines, Right.EditCourse, Right.DecideAnswers, Right.SeeInsights];

    private static readonly IReadOnlyList<Right> Admin = Enum.GetValues<Right>();

    public static IReadOnlyList<Right> Of(Role role) => role switch
    {
        Role.Editor => Editor,
        Role.Admin => Admin,
        _ => throw new ArgumentOutOfRangeException(nameof(role), role, "It has no rights"),
    };
}
