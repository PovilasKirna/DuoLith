using Gandrius.Application.Admin;
using Gandrius.Application.Course;
using Gandrius.Domain.Course;
using Gandrius.Infrastructure.Admin;
using Gandrius.Infrastructure.Database;
using Microsoft.EntityFrameworkCore;

namespace Gandrius.Infrastructure.Course;

internal sealed class TopicEditor(GandriusDbContext database) : ITopicEditor
{
    /// <summary>For a topic that comes from no school programme. The checks of the files in git know it.</summary>
    private const string NoProgramme = "intro";

    public Task<string?> AddAsync(TopicPlan plan, Author by, DateTimeOffset at, CancellationToken cancellationToken) =>
        database.InLockedTransactionAsync(
            CourseDraftStore.DraftLock,
            async cancellation =>
            {
                var topics = await LoadTopicsAsync(cancellation);

                // The answer to the first try can get lost, and then the same one comes again.
                if (topics.Find(topic => TopicPlan.Of(topic, topics) is var other
                    && other with { After = plan.After, Lessons = plan.Lessons } == plan) is { } same)
                {
                    return same.Id;
                }

                var added = new Topic(
                    CourseId.ForTopic(plan.Name, [.. topics.Select(topic => topic.Id)]),
                    plan.Level,
                    position: 0,
                    DescriptionOf(plan, NoProgramme),
                    [.. Enumerable.Repeat(Array.Empty<string>(), plan.Lessons)],
                    practice: []);
                if (!await MoveAsync(added, plan, topics, cancellation))
                {
                    return null;
                }

                database.Add(added);
                database.Add(StoredChange.OfTopic(at, by, added.Id, before: null, plan));
                await database.SaveChangesAsync(cancellation);
                return added.Id;
            },
            cancellationToken);

    public Task<TopicEditResult> ChangeAsync(
        string id, TopicPlan seen, TopicPlan plan, Author by, DateTimeOffset at, CancellationToken cancellationToken) =>
        database.InLockedTransactionAsync(
            CourseDraftStore.DraftLock,
            async cancellation =>
            {
                var topics = await LoadTopicsAsync(cancellation);
                if (topics.Find(topic => topic.Id == id) is not { } topic)
                {
                    return TopicEditResult.NotFound;
                }

                var before = TopicPlan.Of(topic, topics);
                if (before == plan)
                {
                    return TopicEditResult.Done;
                }

                if (before != seen)
                {
                    return TopicEditResult.ChangedSince;
                }

                if (!plan.IsInTheSamePlaceAs(before)
                    && (await WasReleasedAsync(id, cancellation)
                        || !await ArrangeAsync(topic, plan.Lessons, cancellation)
                        || !await MoveAsync(topic, plan, topics, cancellation)))
                {
                    return TopicEditResult.NotPossible;
                }

                topic.Describe(DescriptionOf(plan, topic.Description.Source));
                database.Add(StoredChange.OfTopic(at, by, id, before, plan));
                await database.SaveChangesAsync(cancellation);
                return TopicEditResult.Done;
            },
            cancellationToken);

    private static TopicDescription DescriptionOf(TopicPlan plan, string source) =>
        new(plan.Name, plan.Translation, plan.Grammar, source);

    /// <summary>In the order of the path.</summary>
    private Task<List<Topic>> LoadTopicsAsync(CancellationToken cancellationToken) => database.Topics
        .OrderBy(topic => topic.LevelNumber).ThenBy(topic => topic.Position).ThenBy(topic => topic.Id)
        .ToListAsync(cancellationToken);

    /// <summary>
    /// Also when an earlier version is live again. Learners can have finished its lessons, and those are stored by number.
    /// </summary>
    private Task<bool> WasReleasedAsync(string id, CancellationToken cancellationToken) =>
        database.Database.SqlQuery<bool>($"""
            SELECT EXISTS (
                SELECT 1 FROM course.releases,
                    json_array_elements(content -> 'levels') AS level,
                    json_array_elements(level -> 'topics') AS topic
                WHERE topic ->> 'id' = {id}) AS "Value"
            """).SingleAsync(cancellationToken);

    /// <returns>False when there's no such place.</returns>
    private async Task<bool> MoveAsync(
        Topic topic, TopicPlan plan, IEnumerable<Topic> topics, CancellationToken cancellationToken)
    {
        var others = topics.Where(other => other.LevelNumber == plan.Level && other.Id != topic.Id).ToList();
        var place = plan.After is null ? 0 : others.FindIndex(other => other.Id == plan.After) + 1;
        if ((plan.After is not null && place == 0)
            || !await database.Levels.AnyAsync(level => level.Number == plan.Level, cancellationToken))
        {
            return false;
        }

        others.Insert(place, topic);
        foreach (var (position, each) in others.Index())
        {
            each.Move(plan.Level, position);
        }

        return true;
    }

    /// <summary>Adds empty lessons at the end, or takes them away there. A line that was taken out doesn't keep one.</summary>
    /// <returns>False when one that would go has lines.</returns>
    private async Task<bool> ArrangeAsync(Topic topic, int lessons, CancellationToken cancellationToken)
    {
        var going = topic.Lessons.Skip(lessons).Concat(topic.Practice.Skip(lessons)).SelectMany(ids => ids).ToList();
        if (await database.Lines.AnyAsync(line => going.Contains(line.Id) && line.TakenOutAt == null, cancellationToken))
        {
            return false;
        }

        topic.ArrangeLessons(Fit(topic.Lessons));
        if (topic.Practice.Count > 0)
        {
            topic.ArrangePractice(Fit(topic.Practice));
        }

        return true;

        IReadOnlyList<IReadOnlyList<string>> Fit(IReadOnlyList<IReadOnlyList<string>> lists) =>
            [.. lists.Take(lessons), .. Enumerable.Repeat(Array.Empty<string>(), Math.Max(0, lessons - lists.Count))];
    }
}
