using System.Text.Json;
using System.Text.Json.Serialization;
using Gandrius.Domain.Course;
using Gandrius.Tests.Support;

namespace Gandrius.Domain.Tests.Course;

/// <summary>tools/steps.js has to pass the same cases: test/web/engine/course-steps.test.ts.</summary>
public sealed class StepPlanTests
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter(JsonNamingPolicy.CamelCase) },
        UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow,
    };

    private static readonly SharedCases Cases = JsonSerializer.Deserialize<SharedCases>(
        File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "Data", "steps-cases.json")), Json)!;

    [Fact]
    public void EveryTopicHasItsSteps()
    {
        var levels = Cases.Levels.Select((topics, i) => new ReleasedLevel(
            i + 1, "", [.. topics.Select(topic => new ReleasedTopic(topic.Id, "", "", "", topic.Lessons, topic.Practice))]));
        var ids = Cases.Levels.SelectMany(topics => topics)
            .SelectMany(topic => topic.Lessons.Concat(topic.Practice ?? []))
            .SelectMany(ids => ids).Distinct();
        var course = new ReleasedCourse([.. levels], [.. ids.Select(id => new ReleasedLine(id, ContentOf(id)))]);

        var steps = course.Levels.SelectMany(level => level.Topics).SelectMany(course.LessonsOf).ToList();

        // Records compare lists by reference, so they're compared as JSON.
        Assert.Equal(Cases.Steps.Select(Write), steps.Select(step => Write(new SharedStep(
            step.Id, step.Name, step.Kind, step.Parts, step.LineIds))));
        // A new topic can't take the id of one of them.
        Assert.All(steps, step => Assert.NotEqual(step.Id, CourseId.ForTopic(step.Id, [step.TopicId])));
        Assert.Equal(("darbai", 2), (steps[^1].TopicId, steps[^1].LevelNumber));
    }

    private static string Write(SharedStep step) => JsonSerializer.Serialize(step, Json);

    private static LineContent ContentOf(string id) => id[0] switch
    {
        'd' => new WrittenDrill("[a]", "", [], ""),
        's' => Talks.AtTheCafe,
        _ => new Word(id, id),
    };

    private sealed record SharedCases(SharedTopic[][] Levels, SharedStep[] Steps);

    private sealed record SharedTopic(string Id, string[][] Lessons, string[][]? Practice = null);

    private sealed record SharedStep(string Id, string Name, LessonKind Kind, int Parts, IReadOnlyList<string> ItemIds);
}
