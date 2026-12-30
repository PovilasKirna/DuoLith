using Gandrius.Domain.Course;

namespace Gandrius.Application.Reminders;

/// <summary>For people who stopped two weeks ago. Once for each break, so its day is the last one with a lesson.</summary>
public sealed class BeenAway(IReminderStore reminders, LiveCourse course) : IReminder
{
    /// <summary>In two more days, a later run can catch up.</summary>
    private const int FewestDays = 14;
    private const int MostDays = 16;

    /// <summary>In letters. It's in large type, and should fit on a phone.</summary>
    private const int LongestLine = 40;

    private static readonly TimeOnly From = new(17, 0);
    private static readonly TimeOnly Until = new(20, 0);

    public EmailKind Kind => EmailKind.BeenAway;

    public async Task<DueReminder?> FindAsync(
        Recipient person, DateTimeOffset local, CancellationToken cancellationToken)
    {
        if (!TimeOnly.FromDateTime(local.DateTime).IsBetween(From, Until))
        {
            return null;
        }

        var xpByDay = await reminders.FindXpByDayAsync(person.LearnerId, cancellationToken);
        if (xpByDay.Count == 0)
        {
            return null;
        }

        var last = xpByDay.Keys.Max();
        var days = DateOnly.FromDateTime(local.DateTime).DayNumber - last.DayNumber;
        return days is >= FewestDays and <= MostDays && await FindBestLineAsync(person, cancellationToken) is { } line
            ? new DueReminder(last, line)
            : null;
    }

    /// <summary>The one they know best. A sentence says more than a word.</summary>
    private async Task<AwayEmail?> FindBestLineAsync(Recipient person, CancellationToken cancellationToken) => (
        from known in await course.FindLinesAsync(person.LearnerId, cancellationToken)
        let content = known.Line.Content
        where known.Memory.Strength > 0 && content is Word or Phrase
        let text = content.Lithuanian.First()
        where text.Length <= LongestLine
        orderby known.Memory.Strength descending, content is Phrase descending, known.Line.Id
        select new AwayEmail(text, content.Translation)).FirstOrDefault();
}
