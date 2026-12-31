using Gandrius.Domain.Course;

namespace Gandrius.Application.Course;

/// <summary>Tries out a line in the draft, without keeping it.</summary>
public sealed class PreviewLine(ICourseDraftStore drafts, CourseChecker checker)
{
    /// <param name="id">Of a line that's in the draft, or a new one.</param>
    public async Task<LineTry> ExecuteAsync(string id, LineContent content, CancellationToken cancellationToken)
    {
        var draft = (await drafts.LoadAsync(cancellationToken)).WithoutTakenOut();
        var before = checker.Check(draft).Problems.ToHashSet();
        var after = checker.Check(draft with
        {
            Lines = [.. draft.Lines.Where(line => line.Id != id), new Line(id, topicId: "", position: 0, content)],
        });

        // A sentence in Practice can need a word that only this line teaches. That's this line's problem too.
        return new LineTry(
            after.Lines.FirstOrDefault(line => line.Id == id)?.Content,
            [
                .. after.Problems.Where(problem => problem.Id == id),
                .. after.Problems.Where(problem => problem.Id != id && !before.Contains(problem))
                    .Select(problem => problem with { Message = problem.ToString() }),
            ]);
    }
}

/// <param name="Finished">Null when the grammar rules can't finish it.</param>
public sealed record LineTry(LineContent? Finished, IReadOnlyList<CourseProblem> Problems);
