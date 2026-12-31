using System.Text.Json;
using Gandrius.Domain.Course;

namespace Gandrius.Domain.Tests.Course;

/// <summary>tools/numbers.js has to pass the same cases: test/tools/numbers.test.js.</summary>
public sealed class NumberTests
{
    private static readonly string[] Quarters = ["00", "15", "30", "45"];
    private static readonly SharedCase[] Cases = JsonSerializer.Deserialize<SharedCase[]>(
        File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "Data", "number-cases.json")), JsonSerializerOptions.Web)!;

    [Fact]
    public void HasOthersThatAreEasyToMixUpWithItAndATip()
    {
        foreach (var expected in Cases)
        {
            var number = new Number(expected.Text, "", expected.Shows);

            Assert.Empty(number.FindProblems());
            var finished = number.Finish();
            Assert.Equal(expected.Decoys, finished.Decoys);
            Assert.Equal((expected.Question, expected.Tip), (finished.Question, finished.Tip));
        }
    }

    [Fact]
    public void NothingComesTwice()
    {
        var times = Enumerable.Range(1, 12).SelectMany(hour => Quarters.Select(minutes => $"{hour}:{minutes}"));
        foreach (var shows in Enumerable.Range(1, 100).Select(amount => $"{amount} €").Concat(times))
        {
            var number = new Number("", "", shows);
            Assert.Empty(number.FindProblems());
            Assert.Equal(4, number.Finish().Decoys.Append(shows).Distinct().Count());
            Assert.All(number.Finish().Decoys, other => Assert.Empty(new Number("", "", other).FindProblems()));
        }
    }

    [Theory]
    [InlineData("")]
    [InlineData("0 €")]
    [InlineData("101")]
    [InlineData("15€")]
    [InlineData("13:00")]
    [InlineData("3:20")]
    public void NeedsSomethingToShow(string shows) =>
        Assert.StartsWith($"shows \"{shows}\", which isn't", Assert.Single(new Number("Trys.", "", shows).FindProblems()), StringComparison.Ordinal);

    [Fact]
    public void HalfNeedsAHalfHour() =>
        Assert.Equal(["says half, so it needs a time such as 3:30"], new Number("Pusė keturių.", "", "4:00").FindProblems());

    private sealed record SharedCase(string Text, string Shows, string Question, string[] Decoys, string? Tip);
}
