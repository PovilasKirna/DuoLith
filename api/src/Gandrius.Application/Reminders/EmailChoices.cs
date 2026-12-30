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

/// <summary>
/// What someone just switched. Null leaves an email as it is, because the page can be old: a link in an email can have
/// switched one off meanwhile.
/// </summary>
/// <param name="TimeZone">Null when the browser doesn't know.</param>
public sealed record EmailChange(bool? StreakReminder, bool? WeeklySummary, bool? BeenAway, string? TimeZone)
{
    public EmailChoices ApplyTo(EmailChoices choices) => new(
        StreakReminder ?? choices.StreakReminder,
        WeeklySummary ?? choices.WeeklySummary,
        BeenAway ?? choices.BeenAway,
        TimeZone);
}
