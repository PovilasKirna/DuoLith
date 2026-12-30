using Gandrius.Application.Course;
using Gandrius.Domain.Course;
using Gandrius.Domain.Progress;

namespace Gandrius.Application.Reminders;

/// <summary>What learners know, of the lines that are in the course now.</summary>
public sealed class LiveCourse(IReleaseStore releases, IReminderStore reminders)
{
    public async Task<IReadOnlyList<KnownLine>> FindLinesAsync(Guid learnerId, CancellationToken cancellationToken)
    {
        if (await releases.FindLiveAsync(cancellationToken) is not { } live
            || await releases.FindAsync(live.Number, cancellationToken) is not { } release)
        {
            return [];
        }

        var memories = await reminders.FindMemoriesAsync(learnerId, cancellationToken);
        return
        [
            .. from line in release.Course.Lines
               where memories.ContainsKey(line.Id)
               select new KnownLine(line, memories[line.Id]),
        ];
    }
}

public sealed record KnownLine(ReleasedLine Line, ItemMemory Memory);
