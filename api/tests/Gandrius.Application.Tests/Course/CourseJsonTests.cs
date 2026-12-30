using System.Text.Json;
using Gandrius.Application.Course;
using Gandrius.Domain.Course;
using Gandrius.Tests.Support;

namespace Gandrius.Application.Tests.Course;

public sealed class CourseJsonTests
{
    [Fact]
    public void ReadsBackEverySortOfLine()
    {
        foreach (var line in SmallCourse.Create().Lines)
        {
            var json = CourseJson.Write(line.Content);
            var read = CourseJson.Read<LineContent>(json);

            Assert.IsType(line.Content.GetType(), read);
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
    public void RefusesALineWithAPartMissing() =>
        Assert.Throws<JsonException>(() => CourseJson.Read<LineContent>("""{"kind":"word","text":"katė"}"""));
}
