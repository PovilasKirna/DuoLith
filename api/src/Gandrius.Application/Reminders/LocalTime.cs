using System.Diagnostics.CodeAnalysis;

namespace Gandrius.Application.Reminders;

public static class LocalTime
{
    /// <summary>The time where someone is. In a zone that we don't know, it's UTC.</summary>
    /// <param name="zone">As browsers name it, such as "Europe/Vilnius".</param>
    public static DateTimeOffset In(string? zone, DateTimeOffset now) =>
        zone is not null && TimeZoneInfo.TryFindSystemTimeZoneById(zone, out var known)
            ? TimeZoneInfo.ConvertTime(now, known)
            : now.ToUniversalTime();

    /// <summary>The moment when a day starts there. When the clock skips midnight, that's the first moment after it.</summary>
    public static DateTimeOffset StartOf(DateOnly day, string? zone)
    {
        var midnight = day.ToDateTime(TimeOnly.MinValue);
        return zone is not null && TimeZoneInfo.TryFindSystemTimeZoneById(zone, out var known)
            ? new DateTimeOffset(midnight, known.GetUtcOffset(midnight))
            : new DateTimeOffset(midnight, TimeSpan.Zero);
    }

    public static bool IsKnown([NotNullWhen(true)] string? zone) =>
        zone is not null && TimeZoneInfo.TryFindSystemTimeZoneById(zone, out _);
}
