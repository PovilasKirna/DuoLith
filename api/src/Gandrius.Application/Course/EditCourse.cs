using Gandrius.Domain.Course;

namespace Gandrius.Application.Course;

/// <summary>Changes to the draft. They reach learners with the next release, which is also when they're checked.</summary>
public sealed class EditCourse(ICourseDraftStore drafts)
{
    public async Task<EditResult> AddLineAsync(
        string topicId, string lineId, LineContent content, CancellationToken cancellationToken)
    {
        if (await drafts.FindTopicAsync(topicId, cancellationToken) is null)
        {
            return EditResult.NotFound;
        }

        if (await drafts.FindLineAsync(lineId, cancellationToken) is not null)
        {
            return EditResult.IdTaken;
        }

        drafts.Add(new Line(lineId, topicId, await drafts.NextLinePositionAsync(topicId, cancellationToken), content));
        await drafts.SaveAsync(cancellationToken);
        return EditResult.Done;
    }

    public async Task<EditResult> RewriteLineAsync(
        string lineId, LineContent content, CancellationToken cancellationToken) =>
        await EditAsync(await drafts.FindLineAsync(lineId, cancellationToken), line => line.Rewrite(content), cancellationToken);

    public async Task<EditResult> RemoveLineAsync(string lineId, CancellationToken cancellationToken) =>
        await EditAsync(await drafts.FindLineAsync(lineId, cancellationToken), drafts.Remove, cancellationToken);

    public async Task<EditResult> DescribeTopicAsync(
        string topicId, TopicDescription description, CancellationToken cancellationToken) =>
        await EditAsync(
            await drafts.FindTopicAsync(topicId, cancellationToken), topic => topic.Describe(description), cancellationToken);

    public async Task<EditResult> ArrangeLessonsAsync(
        string topicId, IReadOnlyList<IReadOnlyList<string>> lessons, CancellationToken cancellationToken) =>
        await EditAsync(
            await drafts.FindTopicAsync(topicId, cancellationToken), topic => topic.ArrangeLessons(lessons), cancellationToken);

    private async Task<EditResult> EditAsync<T>(T? found, Action<T> edit, CancellationToken cancellationToken)
        where T : class
    {
        if (found is null)
        {
            return EditResult.NotFound;
        }

        edit(found);
        await drafts.SaveAsync(cancellationToken);
        return EditResult.Done;
    }
}

public enum EditResult
{
    Done,
    NotFound,
    IdTaken,
}
