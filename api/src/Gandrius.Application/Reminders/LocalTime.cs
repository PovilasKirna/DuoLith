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
        if (zone is null || !TimeZoneInfo.TryFindSystemTimeZoneById(zone, out var known))
        {
            return new DateTimeOffset(midnight, TimeSpan.Zero);
        }

        // Where the clock goes back at 01:00, there are two midnights. The one with the larger offset is the first.
        return new DateTimeOffset(
            midnight,
            known.IsAmbiguousTime(midnight) ? known.GetAmbiguousTimeOffsets(midnight).Max() : known.GetUtcOffset(midnight));
    }

    public static bool IsKnown([NotNullWhen(true)] string? zone) =>
        zone is not null && TimeZoneInfo.TryFindSystemTimeZoneById(zone, out _);
}
