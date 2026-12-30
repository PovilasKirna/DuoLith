using System.Globalization;
using Gandrius.Application.Reminders;

namespace Gandrius.Application.Tests.Reminders;

public sealed class LocalTimeTests
{
    [Theory]
    [InlineData("Europe/Vilnius", "2026-12-30T17:00Z", "2026-12-30T19:00+02:00")]
    [InlineData("America/Chicago", "2026-12-30T03:00Z", "2026-12-29T21:00-06:00")]

    // Both changes of the clock in Lithuania, an hour before and right after.
    [InlineData("Europe/Vilnius", "2027-03-28T00:59Z", "2027-03-28T02:59+02:00")]
    [InlineData("Europe/Vilnius", "2027-03-28T01:00Z", "2027-03-28T04:00+03:00")]
    [InlineData("Europe/Vilnius", "2027-10-31T00:59Z", "2027-10-31T03:59+03:00")]
    [InlineData("Europe/Vilnius", "2027-10-31T01:00Z", "2027-10-31T03:00+02:00")]
    [InlineData("Europe/Kaunas", "2026-12-30T17:00Z", "2026-12-30T17:00Z")]
    [InlineData("", "2026-12-30T17:00Z", "2026-12-30T17:00Z")]
    [InlineData(null, "2026-12-30T17:00Z", "2026-12-30T17:00Z")]
    public void ShowsTheTimeWhereSomeoneIs(string? zone, string now, string expected) =>
        Assert.Equal(Read(expected).ToString("o"), LocalTime.In(zone, Read(now)).ToString("o"));

    private static DateTimeOffset Read(string text) => DateTimeOffset.Parse(text, CultureInfo.InvariantCulture);

    [Theory]
    [InlineData("Europe/Vilnius", "2026-12-28", "2026-12-27T22:00Z")]
    [InlineData("Europe/Vilnius", "2027-07-05", "2027-07-04T21:00Z")]
    [InlineData("Africa/Cairo", "2026-04-24", "2026-04-23T22:00Z")] // The clock goes from 23:59 to 01:00
    [InlineData("America/Havana", "2027-11-07", "2027-11-07T04:00Z")] // It goes from 00:59 back to 00:00
    [InlineData("Not/AZone", "2026-12-28", "2026-12-28T00:00Z")]
    [InlineData(null, "2026-12-28", "2026-12-28T00:00Z")]
    public void ADayStartsAtMidnightThere(string? zone, string day, string expected) => Assert.Equal(
        DateTimeOffset.Parse(expected, CultureInfo.InvariantCulture),
        LocalTime.StartOf(DateOnly.Parse(day, CultureInfo.InvariantCulture), zone));
}
