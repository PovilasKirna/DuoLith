namespace Gandrius.Application.Reminders;

/// <summary>One kind of email, and who needs it when.</summary>
public interface IReminder
{
    EmailKind Kind { get; }

    /// <param name="local">The time where they are.</param>
    /// <returns>Null when they don't need one now.</returns>
    Task<DueReminder?> FindAsync(Recipient person, DateTimeOffset local, CancellationToken cancellationToken);
}

/// <param name="Day">Each kind goes out once for each day. It isn't always today.</param>
public sealed record DueReminder(DateOnly Day, ReminderEmail Email);

/// <summary>What one of the emails says.</summary>
public abstract record ReminderEmail;

/// <param name="Days">In a row, two or more.</param>
public sealed record StreakEmail(int Days) : ReminderEmail;

/// <param name="Monday">The first day of the week that it's about.</param>
/// <param name="Done">For each day from Monday, whether they finished a lesson.</param>
/// <param name="NewLines">Lines they answered for the first time.</param>
/// <param name="ReadyLines">Lines to review now.</param>
public sealed record WeekEmail(DateOnly Monday, IReadOnlyList<bool> Done, int Xp, int NewLines, int ReadyLines)
    : ReminderEmail;

/// <summary>Shows one line that they know.</summary>
public sealed record AwayEmail(string Lithuanian, string Translation) : ReminderEmail;
