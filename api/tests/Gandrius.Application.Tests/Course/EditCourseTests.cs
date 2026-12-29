using Gandrius.Application.Course;
using Gandrius.Domain.Course;
using Gandrius.Tests.Support;

namespace Gandrius.Application.Tests.Course;

public sealed class EditCourseTests
{
    private static readonly Word Arbata = new("arbata", "tea");

    private readonly InMemoryDraftStore _drafts = new(SmallCourse.Create());
    private readonly EditCourse _edit;

    public EditCourseTests() => _edit = new EditCourse(_drafts);

    [Fact]
    public async Task AddsALineAtTheEndOfItsTopic()
    {
        Assert.Equal(EditResult.Done, await _edit.AddLineAsync("maistas", "w-arbata", Arbata, default));

        var line = (await _drafts.FindLineAsync("w-arbata", default))!;
        Assert.Equal(("maistas", 4, Arbata), (line.TopicId, line.Position, line.Content));
        Assert.Equal(1, _drafts.Saves);
    }

    [Fact]
    public async Task RefusesATakenIdAndAnUnknownTopic()
    {
        Assert.Equal(EditResult.IdTaken, await _edit.AddLineAsync("maistas", "w-kava", Arbata, default));
        Assert.Equal(EditResult.NotFound, await _edit.AddLineAsync("nothing", "w-arbata", Arbata, default));
        Assert.Equal(0, _drafts.Saves);
    }

    [Fact]
    public async Task RewritesALineUnderTheSameId()
    {
        Assert.Equal(EditResult.Done, await _edit.RewriteLineAsync("w-kava", Arbata, default));

        Assert.Equal(Arbata, (await _drafts.FindLineAsync("w-kava", default))!.Content);
        Assert.Equal(EditResult.NotFound, await _edit.RewriteLineAsync("nothing", Arbata, default));
    }

    [Fact]
    public async Task RemovesALine()
    {
        Assert.Equal(EditResult.Done, await _edit.RemoveLineAsync("w-kava", default));

        Assert.Null(await _drafts.FindLineAsync("w-kava", default));
    }

    [Fact]
    public async Task ChangesATopicAndItsLessons()
    {
        var description = new TopicDescription("Gėrimai", "Drinks", "be + genitive", "kz1.7");

        Assert.Equal(EditResult.Done, await _edit.DescribeTopicAsync("maistas", description, default));
        Assert.Equal(EditResult.Done, await _edit.ArrangeLessonsAsync("maistas", [["w-kava"]], default));

        var topic = (await _drafts.FindTopicAsync("maistas", default))!;
        Assert.Equal(description, topic.Description);
        Assert.Equal([["w-kava"]], topic.Lessons);
        Assert.Equal(EditResult.NotFound, await _edit.ArrangeLessonsAsync("nothing", [], default));
    }
}
