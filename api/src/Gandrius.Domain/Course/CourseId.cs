using System.Text.RegularExpressions;

namespace Gandrius.Domain.Course;

/// <summary>Ids of lines and topics are part of web addresses, and progress is stored under them.</summary>
internal static partial class CourseId
{
    public static string Checked(string id) =>
        Allowed().IsMatch(id)
            ? id
            : throw new ArgumentException($"“{id}” is not an id: use a to z, 0 to 9 and hyphens.", nameof(id));

    [GeneratedRegex(@"^[a-z0-9]+(-[a-z0-9]+)*\z")]
    private static partial Regex Allowed();
}
