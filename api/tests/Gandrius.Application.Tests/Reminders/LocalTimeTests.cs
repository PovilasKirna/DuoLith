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
}
