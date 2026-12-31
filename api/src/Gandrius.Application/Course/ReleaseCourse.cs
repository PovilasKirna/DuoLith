using Gandrius.Domain.Course;

namespace Gandrius.Application.Course;

/// <summary>Turns the draft into the next live version of the course, if nothing is wrong with it.</summary>
public sealed class ReleaseCourse(ReviewRelease review, IReleaseStore releases, TimeProvider clock)
{
    /// <summary>For a command or a deployment: whatever the draft says.</summary>
    public Task<ReleaseResult> ExecuteAsync(CancellationToken cancellationToken) =>
        ReleaseAsync(seen: null, note: null, by: null, cancellationToken);

    /// <param name="seen">The hash of what was on the screen, so that nothing goes out that nobody has seen.</param>
    public Task<ReleaseResult> ExecuteAsync(string seen, string? note, Guid by, CancellationToken cancellationToken) =>
        ReleaseAsync(seen, note, by, cancellationToken);

    private async Task<ReleaseResult> ReleaseAsync(string? seen, string? note, Guid? by, CancellationToken cancellationToken)
    {
        var next = await review.ExecuteAsync(cancellationToken);
        return next switch
        {
            { ContentHash: null } => new CourseRefused(next.Check.Problems),
            _ when seen is not null && seen != next.ContentHash => new CourseNotAsSeen(),
            _ => await releases.ReleaseAsync(
                new NewRelease(
                    next.Check.Course!, next.ContentHash, ReleaseSource.Of(next.Draft), note, by, clock.GetUtcNow()),
                cancellationToken),
        };
    }
}

public abstract record ReleaseResult;

public sealed record CourseReleased(int Number) : ReleaseResult;

/// <summary>The draft says the same as the live version, so no new one was made.</summary>
public sealed record CourseUnchanged(int Number) : ReleaseResult;

public sealed record CourseRefused(IReadOnlyList<CourseProblem> Problems) : ReleaseResult;

/// <summary>Someone has changed the draft since it was on the screen.</summary>
public sealed record CourseNotAsSeen : ReleaseResult;
