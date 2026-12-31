using Gandrius.Application.Answers;
using Gandrius.Application.Course;
using Gandrius.Domain.Course;

namespace Gandrius.Application.Insights;

/// <summary>Puts the numbers next to the course as learners have it now.</summary>
public sealed class ReadInsights(IInsights insights, IReleaseStore releases, TimeProvider clock)
{
    /// <summary>With fewer, a percentage would say more about chance than about the course.</summary>
    public const int FewestTries = 10;

    private const int FullWeeks = 8;

    /// <summary>The last eight weeks and the one that isn't over yet, the oldest first.</summary>
    public async Task<IReadOnlyList<LearningWeek>> ListWeeksAsync(CancellationToken cancellationToken)
    {
        var from = ThisMonday().AddDays(-7 * FullWeeks);
        var weeks = (await insights.ListWeeksAsync(from, cancellationToken)).ToDictionary(week => week.Monday);
        return
        [
            .. from number in Enumerable.Range(0, FullWeeks + 1)
               let monday = @from.AddDays(7 * number)
               select weeks.GetValueOrDefault(monday) ?? new LearningWeek(monday, 0, 0, 0, 0, 0, 0),
        ];
    }

    /// <param name="fullWeeks">How many weeks count, next to this one. Null for all there are.</param>
    public async Task<IReadOnlyList<HardLine>> ListLinesAsync(int? fullWeeks, CancellationToken cancellationToken)
    {
        if (await releases.FindLiveAsync(cancellationToken) is not { } live
            || await releases.FindAsync(live.Number, cancellationToken) is not { Course: var course })
        {
            return [];
        }

        DateTimeOffset? from = fullWeeks is { } weeks
            ? new DateTimeOffset(ThisMonday().AddDays(-7 * weeks), TimeOnly.MinValue, TimeSpan.Zero)
            : null;
        var topics = TopicsOf(course);
        return
        [
            .. from tries in await insights.ListLinesAsync(@from, FewestTries, ReviewAnswers.FewestPeople, cancellationToken)
               let line = course.FindLine(tries.LineId)
               where line is not null && topics.ContainsKey(line.Id)
               let place = topics[line.Id]
               select new HardLine(line, place.Topic, place.Level, tries, InWords(tries.Mistake)),
        ];

        string? InWords(string? given) => given is not null && course.FindLine(given)?.Content is { } picked
            ? $"{picked.Lithuanian.First()} ({picked.Translation})"
            : given;
    }

    private DateOnly ThisMonday()
    {
        var today = DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime);
        return today.AddDays(-(((int)today.DayOfWeek + 6) % 7));
    }

    private static Dictionary<string, (ReleasedTopic Topic, int Level)> TopicsOf(ReleasedCourse course)
    {
        var places = new Dictionary<string, (ReleasedTopic Topic, int Level)>();
        foreach (var (level, topic) in course.Levels.SelectMany(level => level.Topics, (level, topic) => (level, topic)))
        {
            foreach (var line in topic.Lessons.Concat(topic.Practice).SelectMany(ids => ids))
            {
                // A line can come back in a later topic. It belongs where it's taught.
                places.TryAdd(line, (topic, level.Number));
            }
        }

        return places;
    }
}

/// <param name="Mistake">What learners saw when they picked it.</param>
public sealed record HardLine(ReleasedLine Line, ReleasedTopic Topic, int Level, LineTries Tries, string? Mistake);
