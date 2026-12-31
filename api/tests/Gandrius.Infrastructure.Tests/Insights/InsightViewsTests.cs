using Gandrius.Application.Insights;
using Gandrius.Application.Progress;
using Gandrius.Infrastructure.Tests.Progress;
using Gandrius.Tests.Support;

namespace Gandrius.Infrastructure.Tests.Insights;

/// <summary>What the admin panel gets from the views. It's Tuesday 29 December 2026.</summary>
public sealed class InsightViewsTests : ProgressTest
{
    [PostgresFact]
    public async Task ShowsTheLastEightWeeksAndThisOneAlsoWhenNobodyCame()
    {
        await SaveAsync(
            await FindLearnerAsync(),
            Tried("skanu", isRight: true, at: Now.AddDays(-7)),
            Tried("gardu", isRight: false, at: Now.AddDays(-7)),
            Again(Tried("skanu", isRight: true, at: Now.AddDays(-7))),
            Tried("skanu", isRight: true));

        var weeks = await RunAsync<ReadInsights, IReadOnlyList<LearningWeek>>(insights => insights.ListWeeksAsync(default));

        Assert.Equal(9, weeks.Count);
        Assert.Equal(new LearningWeek(new DateOnly(2026, 11, 2), 0, 0, 0, 0, 0, 0), weeks[0]);
        Assert.Equal(new LearningWeek(new DateOnly(2026, 12, 21), 1, 1, 0, 0, FirstTries: 2, FirstTriesRight: 1), weeks[^2]);
        Assert.Equal(new LearningWeek(new DateOnly(2026, 12, 28), 1, 0, 1, 0, 1, 1), weeks[^1]);
    }

    [PostgresFact]
    public async Task ShowsHowOftenTheFirstTryIsRightOnceThereAreEnough()
    {
        for (var i = 0; i < 3; i++)
        {
            await SaveAsync(
                await FindLearnerAsync(),
                Tried("Labai gardu", isRight: false),
                Tried(i == 0 ? "labai gardu!" : "Labai gardu", isRight: false),
                Tried("skanu", isRight: true),
                Again(Tried("skanu", isRight: true)),
                Tried("w-kava", isRight: false, exercise: "picture", line: "w-kava"));
        }

        Assert.Empty(await ListAsync());

        await SaveAsync(await FindLearnerAsync(), Tried("Skanumėlis", isRight: false));

        var line = Assert.Single(await ListAsync());
        Assert.Equal(new LineTries("p-skanu", "typing", 10, 3, "Labai gardu"), line.Tries);
        Assert.Equal(("Maistas", 1, "Labai gardu"), (line.Topic.Name, line.Level, line.Mistake));
    }

    [PostgresFact]
    public async Task CountsAllKindsOfExerciseTogetherForALine()
    {
        await SaveAsync(
            await FindLearnerAsync(),
            [
                .. Enumerable.Range(0, 7).Select(_ => Tried("skanu", isRight: true)),
                .. Enumerable.Range(0, 3).Select(_ => Tried("p-skanu", isRight: false, exercise: "meaning")),
                Again(Tried("skanu", isRight: true)),
                Tried("w-kava", isRight: true, exercise: "picture", line: "w-kava"),
            ]);

        var lines = await RunAsync<ReadInsights, IReadOnlyList<FirstTries>>(insights => insights.CountFirstTriesAsync(default));

        Assert.Equal(new FirstTries("p-skanu", 10, 7), Assert.Single(lines));
        Assert.Empty(await ListAsync()); // neither of the two exercises has enough by itself
    }

    [PostgresFact]
    public async Task AMistakeOfOnePersonStaysTheirs()
    {
        await SaveAsync(
            await FindLearnerAsync(),
            [.. Enumerable.Range(0, 10).Select(_ => Tried("Mano vardas Ona", isRight: false))]);

        Assert.Null(Assert.Single(await ListAsync()).Mistake);
    }

    [PostgresTheory]
    [InlineData("word", "kava (coffee)")]
    [InlineData("typing", "w-kava")]
    public async Task APickedWordIsShownAsLearnersSawIt(string exercise, string mistake)
    {
        for (var i = 0; i < 10; i++)
        {
            await SaveAsync(await FindLearnerAsync(), Tried("w-kava", isRight: false, exercise: exercise));
        }

        Assert.Equal(mistake, Assert.Single(await ListAsync()).Mistake);
    }

    [PostgresFact]
    public async Task OnlyTheWeeksThatWereAskedForCount()
    {
        for (var i = 0; i < 10; i++)
        {
            await SaveAsync(await FindLearnerAsync(), Tried("skanu", isRight: true, at: Now.AddDays(-2)));
        }

        Assert.Empty(await ListAsync(fullWeeks: 0)); // Sunday was the week before
        Assert.Single(await ListAsync(fullWeeks: 1));
        Assert.Single(await ListAsync());
    }

    private Task<IReadOnlyList<HardLine>> ListAsync(int? fullWeeks = null) =>
        RunAsync<ReadInsights, IReadOnlyList<HardLine>>(insights => insights.ListLinesAsync(fullWeeks, default));

    private static ItemAnswered Tried(
        string given, bool isRight, DateTimeOffset? at = null, string exercise = "typing", string line = "p-skanu") =>
        Answered(line, isRight, at) with { Attempt = new Attempt(exercise, given) };

    /// <summary>Later in the same lesson, after the first try.</summary>
    private static ItemAnswered Again(ItemAnswered answered) =>
        answered with { Answer = answered.Answer with { IsRepeat = true } };
}
