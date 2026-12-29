using Gandrius.Domain.Course;
using Gandrius.Domain.Grammar;
using Gandrius.Domain.Grammar.Verbs;
using Gandrius.Infrastructure.Course.Import;
using Gandrius.Tests.Support;

namespace Gandrius.Infrastructure.Tests.Course;

public sealed class CourseFilesTests : IDisposable
{
    private readonly DirectoryInfo _folder = Directory.CreateTempSubdirectory("gandrius-course-");

    public CourseFilesTests()
    {
        Write("course/course.yaml", "Course: { Name: Test }\nModules: [level-1]");
        Write("course/sources.yaml", "kz: { Title: A programme }");
        Write("course/level-1/module.yaml", "Module: { Name: Level 1, Translation: First words }\nSkills: [maistas.yaml]");
        Write("rules/lexicon.yaml", "Verbs: { gerti: [geria, gėrė] }\nGender: { dėdė: m }\nChecked by hand: [katytė]");
        WriteTopic("kz1.7", "- { Id: d-kava, Phrase: 'kav[a]', Translation: coffee, Options: [a = nominative, ą], Tip: A tip. }");
    }

    public void Dispose() => _folder.Delete(recursive: true);

    [Fact]
    public void ReadsTopicsLinesAndTheLexicon()
    {
        var course = CourseFiles.Read(_folder.FullName);

        Assert.Equal("First words", course.Levels.Single().Name);
        Assert.Equal(new TopicDescription("Maistas", "Food", "", "kz1.7"), course.Topics.Single().Description);
        Assert.Equal([["d-kava"]], course.Topics.Single().Lessons);
        var drill = Assert.IsType<WrittenDrill>(course.Lines.Single().Content);
        Assert.Equal([new DrillOption("a", "nominative"), new DrillOption("ą", null)], drill.Options);
        Assert.Equal([new PrincipalParts("gerti", "geria", "gėrė")], course.Lexicon.Verbs);
        Assert.Equal(Gender.Masculine, course.Lexicon.Genders["dėdė"]);
        Assert.Equal(["katytė"], course.Lexicon.CheckedByHand);
    }

    [Theory]
    [InlineData("kz9.1", "- { Id: d-kava, Translation: coffee, Rule: be }", "d-kava needs Frame and Rule")]
    [InlineData("kz9.1", "- { Id: d-kava, Translaton: coffee }", "Translaton")]
    [InlineData("kz9.1", "- { Id: d-kava }", "Translation")]
    [InlineData("xx1.1", "[]", "unknown source xx1.1")]
    public void NamesTheFileThatIsWrong(string source, string drills, string expected)
    {
        WriteTopic(source, drills);

        var error = Assert.Throws<InvalidDataException>(() => CourseFiles.Read(_folder.FullName));

        Assert.Contains("maistas.yaml", error.Message, StringComparison.Ordinal);
        Assert.Contains(expected, error.Message, StringComparison.Ordinal);
    }

    // The same numbers as tools/build.js prints. The 265 lessons include a review for each topic.
    [Fact]
    public void ReadsTheWholeRealCourse()
    {
        var course = CourseFiles.Read(RealCourse.Root);

        Assert.Equal(7, course.Levels.Count);
        Assert.Equal(85, course.Topics.Count);
        Assert.Equal(1046, course.Lines.Count);
        Assert.Equal(265, course.Topics.Sum(topic => topic.Lessons.Count + 1));
        Assert.Equal(392, course.Lines.Count(line => line.Content is FramedDrill));
    }

    private void WriteTopic(string source, string drills) => Write(
        "course/level-1/skills/maistas.yaml",
        $$"""
        Skill: { Id: maistas, Name: Maistas, Translation: Food, Grammar: '', Source: {{source}} }
        Drills:
          {{drills}}
        Lessons: [[d-kava]]
        """);

    private void Write(string path, string text)
    {
        var file = new FileInfo(Path.Combine(_folder.FullName, path));
        file.Directory!.Create();
        File.WriteAllText(file.FullName, text);
    }
}
