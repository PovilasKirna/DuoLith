namespace Gandrius.Application.Reminders;

/// <summary>Which emails someone wants. All are off until they switch them on.</summary>
/// <param name="TimeZone">
/// As their browser names it, such as "Europe/Vilnius". Null when it's unknown, or when everything is off.
/// </param>
public sealed record EmailChoices(bool StreakReminder, bool WeeklySummary, bool BeenAway, string? TimeZone)
{
    public static readonly EmailChoices AllOff = new(false, false, false, null);

    public bool IsAnyOn => StreakReminder || WeeklySummary || BeenAway;
}
