using Gandrius.Application.Course;
using Gandrius.Domain.Course;

namespace Gandrius.Infrastructure.Course;

/// <summary>A line as the history keeps it, before and after a change.</summary>
internal sealed record LineState(LineContent Line, bool IsHeld, bool IsOut)
{
    public static LineState Of(Line line) => new(line.Content, line.IsHeld, line.TakenOutAt is not null);

    public static LineState? Read(string? json) => json is null ? null : CourseJson.Read<LineState>(json);

    public string ToJson() => CourseJson.Write(this);
}
