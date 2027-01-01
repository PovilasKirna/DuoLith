using Gandrius.Application.Admin;
using Gandrius.Application.Course;
using Gandrius.Domain.Course;

namespace Gandrius.Tests.Support;

internal static class CourseEdits
{
    public static readonly Guid Editor = Guid.Parse("01a2c310-fc40-7a0b-a501-315501960732");

    /// <summary>With a key that no database has, so only for what is refused.</summary>
    public static readonly Author Claude = new(Editor, Guid.Parse("01a2c310-fc40-7a0b-a501-315501960733"));

    /// <summary>Changes the line as it is now, whoever changed it last.</summary>
    public static async Task RewriteAsync(this ICourseEditor editor, ICourseDraftStore drafts, string id, LineContent content)
    {
        var edit = await drafts.EditOfAsync(id);
        Assert.Equal(EditResult.Done, await editor.RewriteAsync(edit, content, isHeld: false, CancellationToken.None));
    }

    public static async Task<LineEdit> EditOfAsync(this ICourseDraftStore drafts, string id)
    {
        var draft = await drafts.LoadAsync(CancellationToken.None);
        return new LineEdit(id, draft.Lines.Single(line => line.Id == id).Version, Editor, DateTimeOffset.UtcNow);
    }
}
