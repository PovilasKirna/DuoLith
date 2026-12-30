using System.Text.RegularExpressions;

namespace Gandrius.Domain.Course;

/// <summary>Ids of lines and topics are part of web addresses, and progress is stored under them.</summary>
public static partial class CourseId
{
    private const int MaxLength = 100;

    // Lessons are named after their topic, as in "raides-2", and have to stay within the limit too.
    private const int MaxLengthInCourse = 80;

    /// <summary>For ids that come from outside: of a line, a topic or a lesson.</summary>
    public static bool IsValid(string? id) => id is { Length: <= MaxLength } && Allowed().IsMatch(id);

    internal static string Checked(string id) =>
        IsValid(id) && id.Length <= MaxLengthInCourse
            ? id
            : throw new ArgumentException(
                $"“{id}” is not an id: use a to z, 0 to 9 and hyphens, at most {MaxLengthInCourse}.", nameof(id));

    [GeneratedRegex(@"^[a-z0-9]+(-[a-z0-9]+)*\z")]
    private static partial Regex Allowed();
}
