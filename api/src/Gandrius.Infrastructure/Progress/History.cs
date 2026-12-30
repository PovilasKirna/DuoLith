using System.Collections.Frozen;
using Gandrius.Application.Course;
using Gandrius.Application.Progress;
using Gandrius.Domain.Course;
using Gandrius.Domain.Progress;
using Gandrius.Infrastructure.Database;
using Microsoft.EntityFrameworkCore;

namespace Gandrius.Infrastructure.Progress;

/// <summary>Everything a learner has done, to work their progress out again from the beginning.</summary>
/// <param name="Start">What was there before the first event: the import, or nothing.</param>
/// <param name="Events">In the order in which they were saved.</param>
/// <param name="Lessons">The rows of the finished lessons, by event id.</param>
/// <param name="Courses">Every version of the course that a lesson was saved with.</param>
internal sealed record History(
    SavedProgress Start,
    IReadOnlyList<ProgressEvent> Events,
    IReadOnlyDictionary<Guid, StoredLesson> Lessons,
    IReadOnlyDictionary<int, ReleasedCourse> Courses)
{
    public ReleasedCourse CourseOf(Guid lesson, ReleasedCourse live) =>
        Lessons.TryGetValue(lesson, out var row) ? Courses[row.CourseVersion] : live;

    public static async Task<History> LoadAsync(
        Learner learner, GandriusDbContext database, IReleaseStore releases, CancellationToken cancellationToken)
    {
        var import = await database.Imports.AsNoTracking()
            .SingleOrDefaultAsync(row => row.LearnerId == learner.Id, cancellationToken);
        var answers = await database.Answers.AsNoTracking()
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

        var events = answers.Select(row => (row.Position, Event: (ProgressEvent)row.ToEvent()))
            .Concat(lessons.Select(row => (row.Position, Event: (ProgressEvent)row.ToEvent())))
            .Concat(settings.Select(row => (row.Position, Event: (ProgressEvent)row.ToEvent())))
            .OrderBy(row => row.Position)
            .Select(row => row.Event);
        return new History(
            import?.ToSaved(learner.Revision)
                ?? new SavedProgress(LearnerProgress.Blank, LearnerSettings.Default, learner.Revision),
            [.. events],
            lessons.ToFrozenDictionary(row => row.EventId),
            courses);
    }
}
