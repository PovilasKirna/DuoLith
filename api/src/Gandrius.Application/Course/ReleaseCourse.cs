using Gandrius.Domain.Course;

namespace Gandrius.Application.Course;

/// <summary>Turns the draft into the next live version of the course, if nothing is wrong with it.</summary>
public sealed class ReleaseCourse(
    ICourseDraftStore drafts, IReleaseStore releases, CourseChecker checker, TimeProvider clock)
{
    public async Task<ReleaseResult> ExecuteAsync(CancellationToken cancellationToken)
    {
        var draft = await drafts.LoadAsync(cancellationToken);
        var live = await releases.LoadLiveAsync(cancellationToken);
        var check = checker.Check(draft.ForRelease(live.ContentsById()));
        return check.Course is { } course
            ? await releases.ReleaseAsync(course, CourseJson.HashOf(course), clock.GetUtcNow(), cancellationToken)
            : new CourseRefused(check.Problems);
    }
}

public abstract record ReleaseResult;

public sealed record CourseReleased(int Number) : ReleaseResult;

/// <summary>The draft says the same as the live version, so no new one was made.</summary>
public sealed record CourseUnchanged(int Number) : ReleaseResult;

public sealed record CourseRefused(IReadOnlyList<CourseProblem> Problems) : ReleaseResult;
