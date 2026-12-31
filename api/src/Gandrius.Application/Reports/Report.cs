namespace Gandrius.Application.Reports;

/// <summary>Someone says that a line has a mistake. It doesn't say who, so nobody can answer them.</summary>
/// <param name="Exercise">The kind of exercise, such as "typing".</param>
/// <param name="CourseVersion">The version they had on the screen, which can be older than the live one.</param>
/// <param name="AnswerId">
/// The answer it's about, as the browser named it. What they answered stays there, so that it can be erased in one place.
/// Null when the browser doesn't know any more.
/// </param>
public sealed record Report(
    Guid Id, string LineId, string Exercise, ReportedProblem Problem, int CourseVersion, Guid? AnswerId);

public enum ReportedProblem
{
    Answer,
    Sound,
    Lithuanian,
    English,
}
