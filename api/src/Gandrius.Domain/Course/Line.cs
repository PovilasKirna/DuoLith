namespace Gandrius.Domain.Course;

/// <summary>One word, phrase or drill in the draft. Its id never changes.</summary>
public sealed class Line(string id, string topicId, int position, LineContent content)
{
    public string Id { get; } = CourseId.Checked(id);

    /// <summary>The topic that teaches it. Lessons of other topics can use it too.</summary>
    public string TopicId { get; private set; } = topicId;

    public int Position { get; private set; } = position;

    public LineContent Content { get; private set; } = content;

    /// <summary>
    /// Its text isn't ready yet: the next release leaves it as it is live, or leaves it out when it's new. It stays so
    /// while a line is out, and counts again when it comes back.
    /// </summary>
    public bool IsHeld { get; private set; }

    /// <summary>When it was taken out of the course. Lessons keep its place, for when it comes back.</summary>
    public DateTimeOffset? TakenOutAt { get; private set; }

    /// <summary>Another one after each change, so that nobody writes over what someone else has just saved.</summary>
    public uint Version { get; private set; }

    /// <summary>Goes up when the line has to be checked again, although both sides of it may still read the same.</summary>
    public int Edition { get; private set; }

    public void Rewrite(LineContent content) => Content = content;

    public void AskForNewCheck() => Edition++;

    public void Move(string topicId, int position) => (TopicId, Position) = (topicId, position);

    public void Hold(bool isHeld) => IsHeld = isHeld;

    public void TakeOut(DateTimeOffset at) => TakenOutAt = at.ToUniversalTime();

    public void BringBack() => TakenOutAt = null;
}
