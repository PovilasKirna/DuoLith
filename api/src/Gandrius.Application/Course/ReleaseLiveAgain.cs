namespace Gandrius.Application.Course;

/// <summary>
/// Makes the live version once more from what it was made from, for a deployment with better grammar rules. So those reach
/// the drills, and nothing goes out that is still being written.
/// </summary>
public sealed class ReleaseLiveAgain(IReleaseStore releases, CourseChecker checker)
{
    /// <exception cref="InvalidOperationException">Nothing is live.</exception>
    public Task<ReleaseResult> ExecuteAsync(CancellationToken cancellationToken) =>
        ReleaseCourse.AgainWhenChangedAsync(() => ReleaseAsync(cancellationToken));

    private async Task<ReleaseResult> ReleaseAsync(CancellationToken cancellationToken)
    {
        var live = await releases.FindLiveAsync(cancellationToken)
            ?? throw new InvalidOperationException("There is no live version");
        if (await releases.FindSourceAsync(live.Number, cancellationToken) is not { } source)
        {
            // Someone went back to a version from before sources were kept. It stays as it was made.
            return new CourseUnchanged(live.Number);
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
