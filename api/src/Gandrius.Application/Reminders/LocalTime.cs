namespace Gandrius.Application.Reminders;

public static class LocalTime
{
    /// <summary>The time where someone is. In a zone that we don't know, it's UTC.</summary>
    /// <param name="zone">As browsers name it, such as "Europe/Vilnius".</param>
    public static DateTimeOffset In(string zone, DateTimeOffset now) =>
        TimeZoneInfo.TryFindSystemTimeZoneById(zone, out var known)
            ? TimeZoneInfo.ConvertTime(now, known)
            : now.ToUniversalTime();
}
