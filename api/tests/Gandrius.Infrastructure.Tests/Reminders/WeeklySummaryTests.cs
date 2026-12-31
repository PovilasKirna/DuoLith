using System.Collections.Immutable;
using Gandrius.Application.Progress;
using Gandrius.Application.Reminders;
using Gandrius.Domain.Progress;
using Gandrius.Tests.Support;

namespace Gandrius.Infrastructure.Tests.Reminders;

public sealed class WeeklySummaryTests : ReminderTest
{
    private const string MondayMorning = "2026-12-28T06:00Z"; // 08:00 in Vilnius

    private static readonly EmailChoices InVilnius = new(false, true, false, "Europe/Vilnius");

    [PostgresTheory]
    [InlineData("2026-12-28T05:59Z", 0)] // 07:59 in Vilnius
    [InlineData(MondayMorning, 1)]
    [InlineData("2026-12-28T09:59Z", 1)]
    [InlineData("2026-12-28T10:00Z", 0)] // 12:00
    [InlineData("2026-12-27T08:00Z", 0)] // Sunday
    [InlineData("2026-12-29T08:00Z", 0)] // Tuesday
    public async Task GoesOutOnMondayMorning(string now, int expected)
    {
        await AddAsync(Ona, InVilnius, "2026-12-23");
        Assert.Equal(expected, await RunAsync(now));
    }

    [PostgresFact]
    public async Task CountsTheDaysAndTheXpOfLastWeek()
    {
        // The first and the last are in the weeks around it.
        await AddAsync(Ona, InVilnius, "2026-12-20", "2026-12-21", "2026-12-24", "2026-12-27", "2026-12-28");
        Assert.Equal(1, await RunAsync(MondayMorning));

        var week = Sent();
        Assert.Equal(new DateOnly(2026, 12, 21), week.Monday);
        Assert.Equal([true, false, false, true, false, false, true], week.Done);
        Assert.Equal(30, week.Xp);

        // Once a week.
        Assert.Equal(0, await RunAsync("2026-12-28T07:00Z"));
        Assert.Equal(1, await RunAsync("2027-01-04T06:00Z"));
    }

    [PostgresTheory]
    [InlineData("2026-12-20")]
    [InlineData("2026-12-28")]
    public async Task AWeekWithoutLessonsGetsNone(string day)
    {
        await AddAsync(Ona, InVilnius, day);
        Assert.Equal(0, await RunAsync(MondayMorning));
    }

    [PostgresFact]
    public async Task NewLinesAreThoseAnsweredForTheFirstTimeThatWeek()
    {
        var ona = await AddAsync(Ona, InVilnius, "2026-12-23");

        // Midnight in Vilnius is 22:00 UTC. Of each pair, one is just outside.
        await AnswerAsync(ona, "before", "2026-12-20T21:59:59Z");
        await AnswerAsync(ona, "first", "2026-12-20T22:00Z");
        await AnswerAsync(ona, "last", "2026-12-27T21:59:59Z");
        await AnswerAsync(ona, "after", "2026-12-27T22:00Z");

        // Not new, or only once.
        await AnswerAsync(ona, "before", "2026-12-23T12:00Z");
        await AnswerAsync(ona, "first", "2026-12-24T12:00Z");

        await RunAsync(MondayMorning);
        Assert.Equal(2, Sent().NewLines);
    }

    [PostgresFact]
    public async Task LinesFromAnImportAreNotNew()
    {
        var ona = await AddAsync(Ona, InVilnius);
        await ImportAsync(
            ona.Id,
            LearnerProgress.Blank with
            {
                XpByDay = ImmutableDictionary<DateOnly, int>.Empty.Add(new DateOnly(2026, 12, 22), 15),
                Items = ImmutableDictionary<string, ItemMemory>.Empty.Add("w-kava", new ItemMemory(1, At("2026-12-23T12:00Z"))),
            },
            at: At("2026-12-23T12:00Z"));
        await AnswerAsync(ona, "w-kava", "2026-12-24T12:00Z");
        await AnswerAsync(ona, "p-skanu", "2026-12-24T12:00Z");

        await RunAsync(MondayMorning);
        var week = Sent();
        Assert.Equal(1, week.NewLines);
        Assert.Equal(15, week.Xp);
    }

    [PostgresFact]
    public async Task ReadyLinesAreDueAndStillInTheCourse()
    {
        var ona = await AddAsync(Ona, InVilnius, "2026-12-23");
        await Database.ExecuteAsync(
            $"""
            INSERT INTO progress.item_memory VALUES
                ('{ona.Id}', 'd-be-cukraus', 1, '{MondayMorning}', NULL),
                ('{ona.Id}', 'p-skanu', 1, '2026-12-28T06:01Z', NULL),
                ('{ona.Id}', 'w-gone', 1, '2026-12-24T12:00Z', NULL),
                ('{ona.Id}', 'w-kava', 1, '2026-12-24T12:00Z', '2026-12-25T12:00Z')
            """);

        await RunAsync(MondayMorning);
        Assert.Equal(1, Sent().ReadyLines);
    }

    private WeekEmail Sent() => Assert.IsType<WeekEmail>(Assert.Single(Emails.Sent).Email);

    private Task AnswerAsync(RememberedLearner learner, string item, string at) => Database.ExecuteAsync(
        $"INSERT INTO progress.answers VALUES ('{learner.Id}', gen_random_uuid(), 0, '{item}', true, false, false, '{at}')");
}
