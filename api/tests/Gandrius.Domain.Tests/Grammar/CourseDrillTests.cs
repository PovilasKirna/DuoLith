using System.Globalization;
using Gandrius.Domain.Grammar.Drills;

namespace Gandrius.Domain.Tests.Grammar;

/// <summary>
/// Checks that C# builds every drill in the course exactly as the JavaScript did. Golden/regenerate.js says how to
/// make the expected results again.
/// </summary>
public class CourseDrillTests
{
    private readonly DrillBuilder _builder = new(TestData.Lexicon);

    /// <summary>
    /// Turkish and Lithuanian have their own rules for the letter i, so a comparison or change of case that uses the
    /// server's language would show up here.
    /// </summary>
    [Theory]
    [InlineData("")]
    [InlineData("lt-LT")]
    [InlineData("tr-TR")]
    public void EveryDrillMatchesTheJavaScript(string culture)
    {
        CultureInfo.CurrentCulture = CultureInfo.GetCultureInfo(culture);
        IReadOnlyList<GoldenDrill> golden = TestData.ReadGoldenDrills();

        var differences = golden
            .Select(drill => (drill.Id, Expected: $"{drill.Text} | {drill.Options} | {drill.Tip}", Actual: Format(drill.Template)))
            .Where(drill => !string.Equals(drill.Expected, drill.Actual, StringComparison.Ordinal))
            .Select(drill => $"{drill.Id}\n  expected {drill.Expected}\n  but was  {drill.Actual}");

        Assert.Equal(392, golden.Count);
        Assert.Empty(differences);
    }

    [Fact]
    public void GoldenFileCoversEveryGeneratedDrillInTheCourse()
    {
        Assert.Equal(
            TestData.ReadCourseDrills().Select(Describe),
            TestData.ReadGoldenDrills().Select(drill => Describe(drill.Template)));

        static string Describe(DrillTemplate drill) => $"{drill.Id} | {drill.Frame} | {drill.Rule} | {string.Join(' ', drill.Avoid)}";
    }

    private string Format(DrillTemplate template) => _builder.Build(template).TryGet(out Drill? drill, out var error)
        ? $"{drill.Text} | {string.Join(", ", drill.Options.Select(option => $"{option.Ending} = {option.Name}"))} | {drill.Tip}"
        : $"rejected: {error.Message}";
}
