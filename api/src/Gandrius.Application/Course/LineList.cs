using Gandrius.Domain.Course;

namespace Gandrius.Application.Course;

/// <summary>One of many lines that someone adds to a topic at once.</summary>
/// <param name="Lesson">From 1.</param>
public sealed record PlacedLine(int Lesson, bool IsPractice, LineContent Content);

public static class LineList
{
    public static bool HasRoomFor(this Topic topic, IEnumerable<PlacedLine> lines) =>
        lines.All(line => line.Lesson >= 1 && line.Lesson <= topic.Lessons.Count);

    /// <summary>
    /// Whether each line is new where it goes. The same list can come twice: when the answer to the first try got lost, or
    /// with more lines at its end.
    /// </summary>
    /// <param name="contentOf">Also of lines that were taken out. Those can be brought back.</param>
    public static IReadOnlyList<bool> FindNew(
        this Topic topic, IEnumerable<PlacedLine> lines, Func<string, LineContent?> contentOf)
    {
        var there = AllIn(topic.Lessons, isPractice: false).Concat(AllIn(topic.Practice, isPractice: true))
            .Select(KeyOf).ToHashSet();
        return [.. lines.Select(line => there.Add(KeyOf(line)))];

        IEnumerable<PlacedLine> AllIn(IReadOnlyList<IReadOnlyList<string>> lists, bool isPractice) =>
            from list in lists.Index()
            from id in list.Item
            let content = contentOf(id)
            where content is not null
            select new PlacedLine(list.Index + 1, isPractice, content);

        // All tables of a verb have the same text, so their time belongs to it.
        static (int, bool, Type, string, string?) KeyOf(PlacedLine line) =>
            (line.Lesson, line.IsPractice, line.Content.GetType(), line.Content.ToWrittenText(), (line.Content as Table)?.Form);
    }
}
