using Gandrius.Application.Course;

namespace Gandrius.Api.Admin;

/// <summary>One line with all that its page shows.</summary>
internal sealed class ReadLine(CompareDraft compare, ICourseGrammar grammar, ICourseEditor editor, CourseEditing editing)
{
    public async Task<LineResponse?> FindAsync(string id, CancellationToken cancellationToken)
    {
        var compared = await compare.ExecuteAsync(cancellationToken);
        return compared.Lines.FirstOrDefault(line => line.Written.Id == id) is { } line
            ? line.ToResponse(
                compared.Draft,
                grammar,
                await editor.ListEventsAsync(id, cancellationToken),
                await editing.FindStateAsync(cancellationToken))
            : null;
    }
}
