using System.Text.Json;
using Gandrius.Application.Course;
using Gandrius.Domain.Course;
using Gandrius.Domain.Grammar.Drills;
using Gandrius.Tests.Support;

namespace Gandrius.Application.Tests.Course;

public sealed class CourseJsonTests
{
    [Fact]
    public void ReadsBackEverySortOfLine()
    {
        var pair = new Pair("[Šunį] mato katė.", "The cat [sees] the dog.", "w-kate", "w-suo");
        var number = new Number("Pusė keturių.", "Half past three.", "3:30");
        LineContent[] others =
        [
            new Table("gerti", "to drink", "prs"),
            new FilledTable("gerti", "to drink", DrillForm.Present, ["geriu"], ["gerk"]),
            pair,
            pair.Finish(),
            number,
            number.Finish(),
            Talks.AtTheCafe,
        ];
        foreach (var content in SmallCourse.Create().Lines.Select(line => line.Content).Concat(others))
        {
            var json = CourseJson.Write(content);
            var read = CourseJson.Read<LineContent>(json);

            Assert.IsType(content.GetType(), read);
            Assert.Equal(json, CourseJson.Write(read));
        }
    }

    // Stored releases are in this form, so a change here needs a migration of the database.
    [Fact]
    public void KeepsTheStoredForm() =>
        Assert.Equal(
            """{"kind":"phrase","text":"Čia ąžuolas.","alternatives":["Tai ąžuolas."],"decoys":[],"translation":"This is an oak."}""",
            CourseJson.Write<LineContent>(new Phrase("Čia ąžuolas.", "This is an oak.", ["Tai ąžuolas."], [])));

    // The hash of a release says whether the course has changed.
    [Fact]
    public void ACourseWithoutPracticeIsWrittenAsItWasBeforeThereWasAny()
    {
        var topic = new ReleasedTopic("maistas", "Maistas", "Food", "", [["w-1"]]);

        Assert.Equal(
            """{"id":"maistas","name":"Maistas","translation":"Food","grammar":"","lessons":[["w-1"]]}""",
            CourseJson.Write(topic));
        Assert.Empty(CourseJson.Read<ReleasedTopic>(CourseJson.Write(topic)).Practice);
        Assert.Equal(
            [["p-1"]], CourseJson.Read<ReleasedTopic>(CourseJson.Write(topic with { Practice = [["p-1"]] })).Practice);
    }

    [Fact]
    public void ADrillFromBeforeTheyHadAnAimIsReadAndWrittenAsItWas()
    {
        var line = new ReleasedLine("d-1", new WrittenDrill("Kava su pien[u].", "Coffee with milk.", [new("u", null)], "Tip."));
        var old = CourseJson.Write(line);

        Assert.DoesNotContain("aim", old, StringComparison.Ordinal);
        Assert.Null(CourseJson.Read<ReleasedLine>(old).Aim);
        var aim = new DrillAim(DrillForm.Instrumental, "su");
        Assert.Equal(aim, CourseJson.Read<ReleasedLine>(CourseJson.Write(line with { Aim = aim })).Aim);
    }

    [Fact]
    public void AWordWithoutSyllablesIsWrittenAsItWasBeforeAnyHadThem()
    {
        var word = new Word("kava", "coffee");

        Assert.Equal("""{"kind":"word","text":"kava","translation":"coffee"}""", CourseJson.Write<LineContent>(word));
        var spoken = word with { Syllables = "ka-VA" };
        Assert.Equal(spoken, CourseJson.Read<LineContent>(CourseJson.Write<LineContent>(spoken)));
    }

    [Fact]
    public void SoIsADrill()
    {
        var framed = new FramedDrill("Be {kava:gen}.", "Without coffee.", "be", []);
        var written = new WrittenDrill("Be kav[os].", "Without coffee.", [], "Tip.");

        Assert.All(
            new LineContent[] { framed, written },
            drill => Assert.DoesNotContain("syllables", CourseJson.Write(drill), StringComparison.Ordinal));
        Assert.Contains("ka-VOS", CourseJson.Write<LineContent>(framed with { Syllables = "ka-VOS" }), StringComparison.Ordinal);
        Assert.Contains("ka-VOS", CourseJson.Write<LineContent>(written with { Syllables = "ka-VOS" }), StringComparison.Ordinal);
    }

    [Fact]
    public void ACourseIsWrittenWithoutWhatIsWorkedOut() =>
        Assert.Equal("""{"levels":[],"lines":[]}""", CourseJson.Write(new ReleasedCourse([], [])));

    // The version before this one still answers while a new course is released, and after going back to it.
    [Fact]
    public void LeavesOutKindsOfLinesThatOnlyALaterVersionKnows()
    {
        const string Json = """
            {
              "levels": [{ "number": 1, "name": "One", "topics": [
                { "id": "maistas", "name": "Maistas", "translation": "Food", "grammar": "", "lessons": [["t-1"], ["w-1", "t-1", "t-2", "t-3", "t-4", "t-5", "t-6"]], "practice": [[], ["t-1"]] }
              ] }],
              "lines": [
                { "id": "w-1", "content": { "kind": "word", "text": "kava", "translation": "coffee" } },
                TABLES
              ]
            }
            """;
        var tables = Enumerable.Range(1, 6).Select(n =>
            $$"""{ "id": "t-{{n}}", "content": { "kind": "later", "word": "kava", "translation": "coffee" } }""");

        var course = CourseJson.Read<ReleasedCourse>(Json.Replace("TABLES", string.Join(", ", tables), StringComparison.Ordinal));

        Assert.Equal(["w-1"], course.Lines.Select(line => line.Id));
        var steps = course.LessonsOf(course.FindTopic("maistas")!).ToList();
        // The first step and both to practise had nothing else. The second is still the second, and as long as it was.
        Assert.Equal([("maistas-2", 4), ("maistas-r", 1)], steps.Select(step => (step.Id, step.Parts)));
        Assert.All(steps, step => Assert.Equal(["w-1"], step.LineIds));
    }

    [Fact]
    public void NeverWritesAKindItDoesNotKnow() =>
        Assert.Throws<NotSupportedException>(() => CourseJson.Write(
            CourseJson.Read<LineContent>("""{"kind":"later","translation":"coffee"}""")));

    [Fact]
    public void RefusesALineWithAPartMissing() =>
        Assert.Throws<JsonException>(() => CourseJson.Read<LineContent>("""{"kind":"word","text":"katė"}"""));
}
