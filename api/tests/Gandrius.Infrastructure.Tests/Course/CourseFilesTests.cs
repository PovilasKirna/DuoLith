using Gandrius.Application.Course;
using Gandrius.Domain.Course;
using Gandrius.Domain.Grammar;
using Gandrius.Domain.Grammar.Verbs;
using Gandrius.Infrastructure.Course.Import;
using Gandrius.Infrastructure.Grammar;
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
        Write("rules/lexicon.yaml", "Verbs: { gerti: [geria, gėrė] }\nGender: { dėdė: m }\nAdjectives: [senas]\nChecked by hand: [katytė]");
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
        Assert.Equal(["senas"], course.Lexicon.Adjectives);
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

    [Fact]
    public void ReadsTheSyllablesOfWordsAndDrills()
    {
        WriteTopic(
            "kz1.7",
            "[{ Id: d-kava, Phrase: 'Kav[a].', Translation: Coffee., Options: [a], Tip: Tip., Syllables: ka-VA },"
            + "{ Id: d-kavos, Frame: 'Be {kava:gen}.', Translation: Without coffee., Rule: be, Syllables: ka-VOS }]",
            "New words: [{ Id: w-kava, Word: kava, Syllables: ka-VA, Translation: coffee }]");

        var content = CourseFiles.Read(_folder.FullName).Lines.ToDictionary(line => line.Id, line => line.Content);

        Assert.Equal(new Word("kava", "coffee", "ka-VA"), content["w-kava"]);
        Assert.Equal("ka-VA", ((WrittenDrill)content["d-kava"]).Syllables);
        Assert.Equal("ka-VOS", ((FramedDrill)content["d-kavos"]).Syllables);
    }

    [Fact]
    public void ReadsThePracticeOfEachLesson()
    {
        WriteTopic("kz1.7", "[]", "Practice: [[p-kava], []]");

        Assert.Equal([["p-kava"], []], CourseFiles.Read(_folder.FullName).Topics.Single().Practice);
    }

    [Fact]
    public void ALineThatIsNotReadyWaits()
    {
        WriteTopic(
            "kz1.7",
            "[]",
            "New words: [{ Id: w-kava, Word: kava, Translation: coffee }, { Id: w-arbata, Word: arbata, Translation: tea, Not ready: true }]");

        var course = CourseFiles.Read(_folder.FullName);

        Assert.Equal([("w-kava", false), ("w-arbata", true)], course.Lines.Select(line => (line.Id, line.IsHeld)));
        Assert.Equal(["w-kava"], ReleaseSource.OfFiles(course, live: null).Lines.Select(line => line.Id));

        // Learners have this one already, so it stays as they know it.
        var live = ReleaseSource.Of(course) with
        {
            Lines = [.. course.Lines.Select(line => new SourceLine(line.Id, line.TopicId, new Word(line.Id, "as it was")))],
        };
        Assert.Equal(["coffee", "as it was"], ReleaseSource.OfFiles(course, live).Lines.Select(line => line.Content).Cast<Word>().Select(word => word.Translation));
    }

    [Theory]
    [InlineData("Pairs: [{ Id: waits, Phrase: Katė mato šunį., Translation: The cat sees the dog., Who: katė, Whom: šuo, Not ready: true }]")]
    [InlineData("Numbers: [{ Id: waits, Phrase: Du eurai., Translation: Two euros., Shows: '2 €', Not ready: true }]")]
    public void OtherKindsOfLinesCanWaitToo(string lines)
    {
        WriteTopic("kz1.7", "[]", lines);

        Assert.True(CourseFiles.Read(_folder.FullName).Lines.Single(line => line.Id == "waits").IsHeld);
    }

    [Fact]
    public void ReadsATalk()
    {
        WriteTopic("kz1.7", "[]", TalkWith("{ Reply to: 3, Wrong: [Štai jūsų sąskaita., Ko norėtumėte?] }"));

        var talk = CourseFiles.Read(_folder.FullName).Lines.Single(line => line.Id == "s-kavineje").Content;

        Assert.Equal(CourseJson.Write<LineContent>(Talks.AtTheCafe), CourseJson.Write(talk));
    }

    [Theory]
    [InlineData("{ Question: What?, Wrong: [] }")]
    [InlineData("{ Question: What?, Answer: That, Reply to: 3, Wrong: [] }")]
    public void AQuestionIsEitherAboutTheTalkOrForTheReply(string question)
    {
        WriteTopic("kz1.7", "[]", TalkWith(question));

        var error = Assert.Throws<InvalidDataException>(() => CourseFiles.Read(_folder.FullName));

        Assert.Contains("s-kavineje needs Question and Answer, or Reply to", error.Message, StringComparison.Ordinal);
    }

    private static string TalkWith(string question) =>
        $$"""
        Talks:
        - Id: s-kavineje
          Translation: At the café
          People: [{ Name: The waiter, Voice: zilvinas }, { Name: Ona, Voice: rima }]
          Turns:
          - { Who: The waiter, Phrase: 'Ko norėtumėte?', Translation: 'What would you like?' }
          - { Who: Ona, Phrase: Norėčiau arbatos., Translation: I’d like some tea. }
          - { Who: The waiter, Phrase: 'Su pienu ar be pieno?', Translation: 'With milk or without milk?' }
          - { Who: Ona, Phrase: 'Be pieno, prašau.', Translation: 'Without milk, please.' }
          Questions:
          - { Question: 'What does Ona want?', Answer: Tea without milk, Wrong: [Tea with milk, Coffee without milk] }
          - {{question}}
        """;

    // The same numbers as tools/build.js prints.
    [Fact]
    public void ReadsTheWholeRealCourse()
    {
        var course = CourseFiles.Read(RealCourse.Root);

        Assert.Equal(7, course.Levels.Count);
        Assert.Equal(85, course.Topics.Count);
        Assert.Equal(1046, course.Lines.Count(line => !line.IsHeld));
        Assert.Equal(180, course.Topics.Sum(topic => topic.Lessons.Count));
        Assert.Equal(392, course.Lines.Count(line => line.Content is FramedDrill));
    }

    /// <summary>Everything that would stop a deployment, without a database. Run it after a change in course/.</summary>
    [Fact]
    public void TheRealCourseCanBeReleased()
    {
        var checker = new CourseChecker(new GrammarRulesAdapter(new LithuanianDictionary()));

        var files = CourseFiles.Read(RealCourse.Root);
        var (course, problems, _) = checker.Check(files.ForRelease(new Dictionary<string, LineContent>()));

        Assert.Empty(problems);
        // Nor would the lines that aren't ready, and the import checks those too.
        Assert.Empty(checker.CheckLines(files).Problems);
        var steps = course!.Levels.SelectMany(level => level.Topics).SelectMany(course.LessonsOf).ToList();
        Assert.Equal(
            [(LessonKind.New, 180), (LessonKind.Variations, 180), (LessonKind.Reminder, 84), (LessonKind.Review, 85)],
            steps.CountBy(step => step.Kind).Select(count => (count.Key, count.Value)).Order());
        Assert.Equal((529, 1198), (steps.Count, steps.Sum(step => step.Parts)));
        Assert.All(course.Lines.Where(line => line.Content is Word), line => Assert.NotEmpty(line.Word!.Forms));
    }

    private void WriteTopic(string source, string drills, string practice = "") => Write(
        "course/level-1/skills/maistas.yaml",
        $$"""
        Skill: { Id: maistas, Name: Maistas, Translation: Food, Grammar: '', Source: {{source}} }
        Drills:
          {{drills}}
        Lessons: [[d-kava]]
        {{practice}}
        """);

    private void Write(string path, string text)
    {
        var file = new FileInfo(Path.Combine(_folder.FullName, path));
        file.Directory!.Create();
        File.WriteAllText(file.FullName, text);
    }
}
