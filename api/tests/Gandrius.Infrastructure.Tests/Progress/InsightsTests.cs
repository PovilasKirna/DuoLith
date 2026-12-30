using Gandrius.Application.Progress;
using Gandrius.Tests.Support;

namespace Gandrius.Infrastructure.Tests.Progress;

/// <summary>The views for people who look at the data.</summary>
public sealed class InsightsTests : ProgressTest
{
    [PostgresFact]
    public async Task ShowsWhatPeopleAnsweredAndHowEachLineDoes()
    {
        await SaveAsync(
            await FindLearnerAsync(),
            Tried("p-skanu", "typing", "labai gardu", isRight: false),
            Tried("p-skanu", "typing", "Labai skanu", isRight: true, isRepeat: true),
            Tried("w-kava", "word", "w-kava", isRight: true),
            Tried("w-gone", "word", "w-gone-too", isRight: false));
        await SaveAsync(
            await FindLearnerAsync(),
            Tried("p-skanu", "typing", "Labai gardu", isRight: false),
            new PlacementAnswered(Guid.NewGuid(), "p-skanu", IsRight: true, new Attempt("typing", "skanu"), Now),
            Answered("w-kava"));

        Assert.Equal(
            """
            lesson|-|word|w-gone-too
            lesson|1 Maistas: Labai skanu!|typing|Labai gardu
            lesson|1 Maistas: Labai skanu!|typing|Labai skanu
            lesson|1 Maistas: Labai skanu!|typing|labai gardu
            lesson|1 Maistas: kava|-|-
            lesson|1 Maistas: kava|word|kava (coffee)
            placement test|1 Maistas: Labai skanu!|typing|skanu
            """,
            await ReadLinesAsync(
                """
                place || '|' || coalesce(level || ' ' || topic || ': ' || lithuanian, '-')
                    || '|' || coalesce(exercise, '-') || '|' || coalesce(given, '-')
                """,
                "answers"),
            ignoreLineEndingDifferences: true);
        Assert.Equal(
            """
            0% of 1 w-gone: w-gone-too
            100% of 1 w-kava: -
            33% of 3 p-skanu: labai gardu
            """,
            await ReadLinesAsync(
                "percent_right || '% of ' || answers || ' ' || line || ': ' || coalesce(most_common_mistake, '-')", "lines"),
            ignoreLineEndingDifferences: true);
        Assert.Equal(
            """
            1 learners: w-gone-too
            2 learners: labai gardu
            """,
            await ReadLinesAsync("learners || ' learners: ' || given", "wrong_answers"),
            ignoreLineEndingDifferences: true);
    }

    private static ItemAnswered Tried(string item, string exercise, string given, bool isRight, bool isRepeat = false)
    {
        var answered = Answered(item, isRight);
        return answered with
        {
            Answer = answered.Answer with { IsRepeat = isRepeat },
            Attempt = new Attempt(exercise, given),
        };
    }

    private Task<string> ReadLinesAsync(string line, string view) => Database.QueryAsync<string>(
        $"""
        SELECT string_agg(line, E'\n' ORDER BY line COLLATE "C") FROM (SELECT {line} AS line FROM insights.{view}) AS lines
        """);
}
