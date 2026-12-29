namespace Gandrius.Tests.Support;

/// <summary>Finds the repository's own course/ and rules/ folders.</summary>
internal static class RealCourse
{
    public static string Root { get; } = Find(new DirectoryInfo(AppContext.BaseDirectory));

    private static string Find(DirectoryInfo? folder) =>
        folder is null ? throw new DirectoryNotFoundException("No course/course.yaml above the tests")
        : File.Exists(Path.Combine(folder.FullName, "course", "course.yaml")) ? folder.FullName
        : Find(folder.Parent);
}
