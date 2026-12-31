namespace Gandrius.Application.Course;

/// <summary>
/// Makes the live version once more from what it was made from, for a deployment with better grammar rules. So those reach
/// the drills, and nothing goes out that is still being written.
/// </summary>
public sealed class ReleaseLiveAgain(IReleaseStore releases, CourseChecker checker)
{
    /// <exception cref="InvalidOperationException">Nothing is live, or it's from before sources were kept.</exception>
    public Task<ReleaseResult> ExecuteAsync(CancellationToken cancellationToken) =>
        ReleaseCourse.AgainWhenChangedAsync(() => ReleaseAsync(cancellationToken));

    private async Task<ReleaseResult> ReleaseAsync(CancellationToken cancellationToken)
    {
        if (await releases.FindLiveAsync(cancellationToken) is not { } live
            || await releases.FindSourceAsync(live.Number, cancellationToken) is not { } source)
        {
            throw new InvalidOperationException("There is no live version with a source");
        }

        var check = checker.Check(source.ToDraft());
        return check.Course is not { } course
            ? new CourseRefused(check.Problems)
            : await releases.ReleaseAsync(
                new NewRelease(
                    course, CourseJson.HashOf(course), source, live.Number, Note: null, By: null, IsFromDraft: false),
                cancellationToken);
    }
}
