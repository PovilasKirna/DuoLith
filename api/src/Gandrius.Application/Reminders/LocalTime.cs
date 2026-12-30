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

    public static bool IsKnown([NotNullWhen(true)] string? zone) =>
        zone is not null && TimeZoneInfo.TryFindSystemTimeZoneById(zone, out _);
}
