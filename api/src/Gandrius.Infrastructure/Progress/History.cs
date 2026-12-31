using System.Collections.Frozen;
using Gandrius.Application.Course;
using Gandrius.Application.Progress;
using Gandrius.Domain.Course;
using Gandrius.Domain.Progress;
using Gandrius.Infrastructure.Database;
using Microsoft.EntityFrameworkCore;

namespace Gandrius.Infrastructure.Progress;

/// <summary>Everything a learner has done, to work their progress out again from the beginning.</summary>
/// <param name="imports">The learner's own first, and then those of guests who joined.</param>
/// <param name="events">In the order in which they were saved.</param>
/// <param name="guests">Which guest an event came with, by its id. The learner's own aren't in it.</param>
/// <param name="lessons">The rows of the finished lessons, by event id.</param>
/// <param name="courses">Every version of the course that a lesson was saved with.</param>
internal sealed class History(
    int revision,
    IReadOnlyList<History.Totals> imports,
    IReadOnlyList<ProgressEvent> events,
    IReadOnlyDictionary<Guid, Guid> guests,
    IReadOnlyDictionary<Guid, StoredLesson> lessons,
    IReadOnlyDictionary<int, ReleasedCourse> courses)
{
    public static async Task<History> LoadAsync(
        Learner learner, GandriusDbContext database, IReleaseStore releases, CancellationToken cancellationToken)
    {
        var imports = await database.Imports.AsNoTracking()
            .Where(row => row.LearnerId == learner.Id)
            .OrderBy(row => row.GuestId != null).ThenBy(row => row.ImportedAt).ToListAsync(cancellationToken);
        var answers = await database.Answers.AsNoTracking()
            .Where(row => row.LearnerId == learner.Id).ToListAsync(cancellationToken);
        var knownChanges = await database.KnownChanges.AsNoTracking()
            .Where(row => row.LearnerId == learner.Id).ToListAsync(cancellationToken);
        var settings = await database.SettingsChanges.AsNoTracking()
            .Where(row => row.LearnerId == learner.Id).ToListAsync(cancellationToken);

        // Tracked, because their XP can change.
        var lessons = await database.FinishedLessons
            .Where(row => row.LearnerId == learner.Id).ToListAsync(cancellationToken);

        var courses = new Dictionary<int, ReleasedCourse>();
        foreach (var version in lessons.Select(row => row.CourseVersion).Distinct())
        {
            var release = await releases.FindAsync(version, cancellationToken)
                ?? throw new InvalidOperationException($"Release {version} is missing, but a lesson was saved with it");
            courses.Add(version, release.Course);
        }

        var rows = answers.Select(row => (row.Position, row.GuestId, Event: (ProgressEvent)row.ToEvent()))
            .Concat(lessons.Select(row => (row.Position, row.GuestId, Event: (ProgressEvent)row.ToEvent())))
            .Concat(knownChanges.Select(row => (row.Position, row.GuestId, Event: (ProgressEvent)row.ToEvent())))
            .Concat(settings.Select(row => (row.Position, GuestId: (Guid?)null, Event: (ProgressEvent)row.ToEvent())))
            .OrderBy(row => row.Position)
            .ToList();
        return new History(
            learner.Revision,
            [.. imports.Select(row => new Totals(row.ToSaved(learner.Revision), row.ImportedAt, row.GuestId))],
            [.. rows.Select(row => row.Event)],
            rows.Where(row => row.GuestId is not null).ToFrozenDictionary(row => row.Event.Id, row => row.GuestId!.Value),
            lessons.ToFrozenDictionary(row => row.EventId),
            courses);
    }

    /// <summary>Works everything out again, and corrects the XP of saved lessons.</summary>
    /// <param name="added">Events that aren't saved yet.</param>
    /// <param name="live">The course for the lessons among those.</param>
    public ReplayedProgress Replay(IReadOnlyList<ProgressEvent> added, ReleasedCourse live) =>
        Replay(added, lesson => lessons.TryGetValue(lesson.Id, out var row) ? courses[row.CourseVersion] : live);

    /// <inheritdoc cref="Replay(IReadOnlyList{ProgressEvent}, ReleasedCourse)"/>
    public ReplayedProgress Replay() => Replay([], lesson => courses[lessons[lesson.Id].CourseVersion]);

    private ReplayedProgress Replay(IReadOnlyList<ProgressEvent> added, Func<LessonFinished, ReleasedCourse> courseOf)
    {
        var replayed = FindStart().After(events.Concat(added).InOrder(), courseOf, FindKnownLater);
        foreach (var (id, row) in lessons)
        {
            row.Xp = replayed.Xp[id];
        }

        return replayed;
    }

    /// <summary>What was there before the first event. The settings are the learner's own, never those of a guest.</summary>
    private SavedProgress FindStart()
    {
        var own = imports.SingleOrDefault(import => import.GuestId is null);
        var progress = imports.Count == 0 ? LearnerProgress.Blank : imports[0].Saved.Progress;
        if (imports.Count > 1)
        {
            var last = imports.Max(import => import.At);
            progress = imports.Skip(1).Aggregate(progress, (sum, import) => sum.With(import.Saved.Progress, last));
        }

        return new SavedProgress(progress, own?.Saved.Settings ?? LearnerSettings.Default, revision);
    }

    /// <summary>
    /// The items of later imports that came from another browser than the event. An import knows everything from before it
    /// in its own browser. What that browser sends afterwards is always newer, even if a slow clock or a lost connection
    /// makes it look older.
    /// </summary>
    private IReadOnlySet<string>? FindKnownLater(ProgressEvent next)
    {
        if (imports.Count == 0)
        {
            return null;
        }

        Guid? guest = guests.TryGetValue(next.Id, out var id) ? id : null;
        var later = imports.Where(import => import.GuestId != guest && import.At > next.At).ToList();
        return later.Count switch
        {
            0 => null,
            1 => later[0].Items,
            _ => later.SelectMany(import => import.Items).ToHashSet(),
        };
    }

    /// <summary>An import.</summary>
    internal sealed record Totals(SavedProgress Saved, DateTimeOffset At, Guid? GuestId)
    {
        public IReadOnlySet<string> Items { get; } = Saved.Progress.Items.Keys.ToFrozenSet();
    }
}
