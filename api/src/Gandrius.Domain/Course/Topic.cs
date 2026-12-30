namespace Gandrius.Domain.Course;

/// <param name="Name">In Lithuanian.</param>
/// <param name="Grammar">The grammar it covers, in English.</param>
/// <param name="Source">The programme and section that its place in the course comes from, such as "kz1.3".</param>
public sealed record TopicDescription(string Name, string Translation, string Grammar, string Source);

/// <summary>
/// A topic in the draft. Its lessons are ordered lists of line ids, one for each New step. Practice has none, or a list of
/// sentences for each lesson, which can be empty.
/// </summary>
public sealed class Topic(
    string id,
    int levelNumber,
    int position,
    TopicDescription description,
    IReadOnlyList<IReadOnlyList<string>> lessons,
    IReadOnlyList<IReadOnlyList<string>> practice)
{
    // EF Core can't pass a value object to a constructor. It sets the description afterwards.
    private Topic(
        string id,
        int levelNumber,
        int position,
        IReadOnlyList<IReadOnlyList<string>> lessons,
        IReadOnlyList<IReadOnlyList<string>> practice)
        : this(id, levelNumber, position, null!, lessons, practice)
    {
    }

    public string Id { get; } = CourseId.Checked(id);

    public int LevelNumber { get; private set; } = levelNumber;

    public int Position { get; private set; } = position;

    public TopicDescription Description { get; private set; } = description;

    public IReadOnlyList<IReadOnlyList<string>> Lessons { get; private set; } = lessons;

    public IReadOnlyList<IReadOnlyList<string>> Practice { get; private set; } = practice;

    public void Describe(TopicDescription description) => Description = description;

    public void ArrangeLessons(IReadOnlyList<IReadOnlyList<string>> lessons) => Lessons = lessons;

    public void ArrangePractice(IReadOnlyList<IReadOnlyList<string>> practice) => Practice = practice;

    public void Move(int levelNumber, int position) => (LevelNumber, Position) = (levelNumber, position);
}
