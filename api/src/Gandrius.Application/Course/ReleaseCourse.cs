using Gandrius.Domain.Course;

namespace Gandrius.Application.Course;

/// <summary>Turns the draft into the next live version of the course, if nothing is wrong with it.</summary>
public sealed class ReleaseCourse(ReviewRelease review, IReleaseStore releases, TimeProvider clock)
{
    private const int MostTries = 3;

    /// <summary>For a command or a deployment: whatever the draft says.</summary>
    public async Task<ReleaseResult> ExecuteAsync(CancellationToken cancellationToken)
    {
        ReleaseResult result = new CourseNotAsSeen();
        for (var tries = 0; result is CourseNotAsSeen && tries < MostTries; tries++)
        {
            result = await ReleaseAsync(seen: null, note: null, by: null, cancellationToken);
        }

        return result;
    }

    /// <param name="seen">What <see cref="NextRelease.Seen"/> was on the screen, so that nothing goes out that nobody has seen.</param>
    public Task<ReleaseResult> ExecuteAsync(string seen, string? note, Guid by, CancellationToken cancellationToken) =>
        ReleaseAsync(seen, note, by, cancellationToken);

    private async Task<ReleaseResult> ReleaseAsync(string? seen, string? note, Guid? by, CancellationToken cancellationToken)
    {
        var next = await review.ExecuteAsync(cancellationToken);
        return next switch
        {
            { ContentHash: null } => new CourseRefused(next.Check.Problems),
            _ when seen is not null && seen != next.Seen => new CourseNotAsSeen(),
            _ => await releases.ReleaseAsync(
                new NewRelease(
                    next.Check.Course!, next.ContentHash, next.Source, note, by, clock.GetUtcNow()),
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
