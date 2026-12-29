namespace Gandrius.Domain.Course;

/// <summary>One word, phrase or drill in the draft. Its id never changes.</summary>
public sealed class Line(string id, string topicId, int position, LineContent content)
{
    public string Id { get; } = CourseId.Checked(id);

    /// <summary>The topic that teaches it. Lessons of other topics can use it too.</summary>
    public string TopicId { get; private set; } = topicId;

    public int Position { get; private set; } = position;

    public LineContent Content { get; private set; } = content;

    public void Rewrite(LineContent content) => Content = content;

    public void Move(string topicId, int position) => (TopicId, Position) = (topicId, position);
}
