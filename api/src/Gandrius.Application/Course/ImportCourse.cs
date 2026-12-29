using Gandrius.Domain.Course;

namespace Gandrius.Application.Course;

/// <summary>Makes the draft equal to a course that was written elsewhere. Doing it twice changes nothing.</summary>
public sealed class ImportCourse(ICourseDraftStore drafts, CourseChecker checker)
{
    public async Task<ImportResult> ExecuteAsync(CourseDraft course, CancellationToken cancellationToken)
    {
        var problems = checker.Check(course).Problems;
        return problems.Count > 0
            ? new ImportResult(null, problems)
            : new ImportResult(await drafts.ReplaceAsync(course, cancellationToken), []);
    }
}

/// <param name="Changes">Null when the course was refused.</param>
public sealed record ImportResult(DraftChanges? Changes, IReadOnlyList<CourseProblem> Problems);
