using Gandrius.Application.Progress;
using Gandrius.Application.Reports;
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

        // Learners don't see changes to the draft until they are released.
        await Database.ExecuteAsync("UPDATE course.topics SET name = 'Gėrimai'; DELETE FROM course.lines WHERE id = 'w-kava'");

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

    [PostgresFact]
    public async Task ShowsReportsWithTheAnswerOnceItHasArrived()
    {
        var typed = Tried("p-skanu", "typing", "labai gardu", isRight: false);
        var picked = Tried("w-kava", "picture", "w-kava", isRight: false);
        await SaveReportAsync("p-skanu", "typing", ReportedProblem.Answer, typed.Id);
        await SaveReportAsync("w-kava", "picture", ReportedProblem.English, picked.Id);
        await SaveReportAsync("w-kava", "typing", ReportedProblem.Sound, answer: null);
        await SaveAsync(await FindLearnerAsync(), typed, picked);

        Assert.Equal(
            """
            Answer 1 Maistas: Labai skanu!|typing|labai gardu
            English 1 Maistas: kava|picture|kava (coffee)
            Sound 1 Maistas: kava|typing|-
            """,
            await ReadLinesAsync(
                """
                problem || ' ' || level || ' ' || topic || ': ' || lithuanian || '|' || exercise || '|' || coalesce(given, '-')
                """,
                "reports"),
            ignoreLineEndingDifferences: true);
    }

    [PostgresFact]
    public async Task ShowsHowEachWeekWent()
    {
        var (lastWeek, between, longAgo) = (Now.AddDays(-7), Now.AddDays(-14), Now.AddDays(-21));
        await SaveAsync(
            await FindLearnerAsync(),
            Tried("p-skanu", "typing", "gardu", isRight: false, at: longAgo),
            Finished("maistas-2", between),
            Tried("p-skanu", "typing", "gardu", isRight: false, at: lastWeek),
            Finished("maistas-1", lastWeek),
            Tried("p-skanu", "typing", "skanu", isRight: true),
            Tried("p-skanu", "typing", "gardu", isRight: false, isRepeat: true));
        await SaveAsync(
            await FindLearnerAsync(),
            Tried("p-skanu", "typing", "skanu", isRight: true, at: lastWeek));
        await SaveAsync(
            await FindLearnerAsync(),
            Tried("p-skanu", "typing", "skanu", isRight: true, at: longAgo),
            Tried("p-skanu", "typing", "gardu", isRight: false));

        Assert.Equal(
            """
            2026-12-07: 2 learners, 2 new, 0 back, 0 lessons, 2 answers, 50%
            2026-12-14: 1 learners, 0 new, 1 back, 1 lessons, 0 answers, -
            2026-12-21: 2 learners, 1 new, 1 back, 1 lessons, 2 answers, 50%
            2026-12-28: 2 learners, 0 new, 1 back, 0 lessons, 3 answers, 50%
            """,
            await ReadLinesAsync(
                """
                week || ': ' || learners || ' learners, ' || new_learners || ' new, ' || back_from_last_week || ' back, '
                    || lessons_finished || ' lessons, ' || answers || ' answers, ' || coalesce(percent_right || '%', '-')
                """,
                "weeks"),
            ignoreLineEndingDifferences: true);
        Assert.Equal(
            """
            2026-12-07 p-skanu typing: 50% of 2 from 2
            2026-12-21 p-skanu typing: 50% of 2 from 2
            2026-12-28 p-skanu typing: 50% of 2 from 2
            """,
            await ReadLinesAsync(
                """
                week || ' ' || line || ' ' || exercise || ': ' || percent_right || '% of ' || answers || ' from ' || learners
                """,
                "line_weeks"),
            ignoreLineEndingDifferences: true);
    }

    private static ItemAnswered Tried(
        string item, string exercise, string given, bool isRight, bool isRepeat = false, DateTimeOffset? at = null)
    {
        var answered = Answered(item, isRight, at);
        return answered with
        {
            Answer = answered.Answer with { IsRepeat = isRepeat },
            Attempt = new Attempt(exercise, given),
        };
    }

    private Task SaveReportAsync(string line, string exercise, ReportedProblem problem, Guid? answer) =>
        RunAsync<IReportStore>(reports =>
            reports.SaveAsync(new Report(Guid.NewGuid(), line, exercise, problem, CourseVersion: 1, answer), Now, default));

    private Task<string> ReadLinesAsync(string line, string view) => Database.QueryAsync<string>(
        $"""
        SELECT string_agg(line, E'\n' ORDER BY line COLLATE "C") FROM (SELECT {line} AS line FROM insights.{view}) AS lines
        """);
}
