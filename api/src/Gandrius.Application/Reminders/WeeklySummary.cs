namespace Gandrius.Application.Reminders;

/// <summary>On Monday morning, for people who finished a lesson in the week before.</summary>
public sealed class WeeklySummary(IReminderStore reminders, LiveCourse course) : IReminder
{
    private const int DaysInWeek = 7;

    private static readonly TimeOnly From = new(8, 0);
    private static readonly TimeOnly Until = new(12, 0);

    public EmailKind Kind => EmailKind.WeeklySummary;

    public async Task<DueReminder?> FindAsync(
        Recipient person, DateTimeOffset local, CancellationToken cancellationToken)
    {
        if (local.DayOfWeek is not DayOfWeek.Monday || !TimeOnly.FromDateTime(local.DateTime).IsBetween(From, Until))
        {
            return null;
        }

        var today = DateOnly.FromDateTime(local.DateTime);
        var monday = today.AddDays(-DaysInWeek);
        var xpByDay = await reminders.FindXpByDayAsync(person.LearnerId, cancellationToken);
        var week = Enumerable.Range(0, DaysInWeek).Select(day => xpByDay.GetValueOrDefault(monday.AddDays(day))).ToArray();
        if (week.Sum() == 0)
        {
            return null;
        }

        var newLines = await reminders.CountNewLinesAsync(
            person.LearnerId,
            LocalTime.StartOf(monday, person.TimeZone),
            LocalTime.StartOf(today, person.TimeZone),
            cancellationToken);
        var known = await course.FindLinesAsync(person.LearnerId, cancellationToken);
        return new DueReminder(today, new WeekEmail(
            monday,
            [.. week.Select(xp => xp > 0)],
            week.Sum(),
            newLines,
            known.Count(line => line.Memory.IsReady(local))));
    }
}
