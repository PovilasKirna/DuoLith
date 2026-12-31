using Gandrius.Domain.Course;

namespace Gandrius.Application.Course;

/// <summary>Makes the draft equal to a course that was written elsewhere. Doing it twice changes nothing.</summary>
public sealed class ImportCourse(ICourseDraftStore drafts, CourseChecker checker)
{
    public async Task<ImportResult> ExecuteAsync(CourseDraft course, CancellationToken cancellationToken)
    {
        var problems = checker.CheckLines(course).Problems;
        if (problems.Count > 0)
        {
            return new ImportResult(null, problems);
        }

        var changes = await drafts.ReplaceAsync(course, cancellationToken);
        return new ImportResult(changes, [], IsEditedInPanel: changes is null);
    }
}

/// <param name="Changes">Null when the course was refused.</param>
/// <param name="IsEditedInPanel">Why it was refused when nothing is wrong with it: the draft isn't from git any more.</param>
public sealed record ImportResult(
    DraftChanges? Changes, IReadOnlyList<CourseProblem> Problems, bool IsEditedInPanel = false);
