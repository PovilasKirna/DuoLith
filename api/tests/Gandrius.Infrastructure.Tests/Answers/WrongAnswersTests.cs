using Gandrius.Application.Answers;
using Gandrius.Application.Course;
using Gandrius.Application.Progress;
using Gandrius.Domain.Course;
using Gandrius.Infrastructure.Tests.Progress;
using Gandrius.Tests.Support;

namespace Gandrius.Infrastructure.Tests.Answers;

public sealed class WrongAnswersTests : ProgressTest
{
    private static readonly Guid Editor = Guid.NewGuid();

    [PostgresFact]
    public async Task ShowsWhatSeveralPeopleWroteAndNeverWhatFewerDid()
    {
        await GiveAsync("Labai gardu", "labai gardu!", "Labai  gardu");
        await GiveAsync("Mano vardas Ona", "Mano vardas Ona");
        await SaveAsync(await FindLearnerAsync(), [.. Enumerable.Range(0, 5).Select(_ => Tried("Skanėstas"))]);

        var answer = Assert.Single((await ReviewAsync()).ToDecide);

        Assert.Equal(("p-skanu", "Labai gardu", 3), (answer.Answer.LineId, answer.Answer.Given, answer.Answer.People));
        Assert.Equal(["sentence", "typing"], answer.Answer.Exercises);
        Assert.Equal(("Labai skanu!", "Maistas"), (((Phrase)answer.Line.Content).Text, answer.Topic.Description.Name));
    }

    [PostgresFact]
    public async Task OnlyLithuanianThatCouldBeRightCounts()
    {
        for (var i = 0; i < 3; i++)
        {
            await SaveAsync(
                await FindLearnerAsync(),
                Tried("Labai gardu", "dictation"),
                Tried("Very nice", "meaning"),
                Tried("Skanu", "typing"), // Right by now, but not in the version they had
                Tried("...", "typing"),
                Tried("___", "typing"),
                Tried("arbata", "typing", line: "w-kava"));
        }

        Assert.Empty((await ReviewAsync()).ToDecide);
    }

    [PostgresFact]
    public async Task AnswersToAnEarlierTextDontCount()
    {
        await GiveAsync("Labai gardu", "Labai gardu", "Labai gardu");
        await RewriteAsync("Buvo skanu!");

        // Nobody has the new text yet, so what they say about the old one still counts.
        Assert.Single((await ReviewAsync()).ToDecide);

        await RunAsync<ReleaseCourse>(release => release.ExecuteAsync(default));
        Assert.Empty((await ReviewAsync()).ToDecide);

        await GiveAsync(1, "Labai gardu", "Labai gardu", "Labai gardu");
        Assert.Empty((await ReviewAsync()).ToDecide);
        await GiveAsync(2, "Buvo gardu", "Buvo gardu", "Buvo gardu");
        Assert.Equal("Buvo gardu", Assert.Single((await ReviewAsync()).ToDecide).Answer.Given);

        await RunAsync<IReleaseStore, bool>(releases => releases.MakeLiveAsync(1, by: null, default));
        Assert.Equal(["Labai gardu"], (await ReviewAsync()).ToDecide.Select(each => each.Answer.Given));
    }

    [PostgresFact]
    public async Task AnAcceptedAnswerIsInTheDraftAndInTheHistoryOfItsLine()
    {
        await GiveAsync("labai gardu", "labai gardu", "labai gardu");

        Assert.Equal(DecisionResult.Done, await DecideAsync("labai gardu", isAccepted: true));
        Assert.Equal(DecisionResult.Done, await DecideAsync("labai gardu", isAccepted: true));

        Assert.Equal(["Skanu!", "Labai gardu!"], (await FindPhraseAsync()).Alternatives);
        var change = Assert.Single(await RunAsync<ICourseEditor, IReadOnlyList<LineEvent>>(
            editor => editor.ListEventsAsync("p-skanu", default)));
        Assert.Equal(LineField.Alternatives, Assert.Single(change.Changes).Field);
        var review = await ReviewAsync();
        Assert.Empty(review.ToDecide);
        Assert.True(Assert.Single(review.Decided).Decision.IsAccepted);
        Assert.Equal(DecisionResult.AlreadyRight, await DecideAsync("Labai gardu", isAccepted: false));
    }

    [PostgresFact]
    public async Task AWrongAnswerDoesntComeBackAndCanStillBeAccepted()
    {
        await GiveAsync("Labai gardu", "Labai gardu", "Labai gardu");

        await DecideAsync("Labai gardu", isAccepted: false);

        await GiveAsync("labai gardu", "labai gardu", "labai gardu", "labai gardu");
        var review = await ReviewAsync();
        Assert.Empty(review.ToDecide);
        Assert.False(Assert.Single(review.Decided).Decision.IsAccepted);
        Assert.Equal(["Skanu!"], (await FindPhraseAsync()).Alternatives);

        await DecideAsync("Labai gardu", isAccepted: true);
        Assert.True(Assert.Single((await ReviewAsync()).Decided).Decision.IsAccepted);
    }

    [PostgresFact]
    public async Task AnAnswerThatWasTakenOutOfTheLineAgainComesBack()
    {
        await GiveAsync("Labai gardu", "Labai gardu", "Labai gardu");
        await DecideAsync("Labai gardu", isAccepted: true);

        await RewriteAsync("Labai skanu!");

        var review = await ReviewAsync();
        Assert.Single(review.ToDecide);
        Assert.Empty(review.Decided);

        // It's as new as the first time, with whoever it was now.
        var other = Guid.NewGuid();
        await DecideAsync("Labai gardu", isAccepted: true, by: other);
        Assert.Equal(other, await Database.QueryAsync<Guid>("SELECT by FROM course.answer_decisions"));
    }

    [PostgresFact]
    public async Task OnlyAPhraseCanHaveMoreThanOneRightAnswer()
    {
        Assert.Equal(DecisionResult.NotFound, await DecideAsync("arbata", isAccepted: true, line: "w-kava"));
        Assert.Equal(DecisionResult.NotFound, await DecideAsync("arbata", isAccepted: true, line: "p-gone"));
    }

    [PostgresFact]
    public async Task NothingIsSaidAboutALineThatHasChanged()
    {
        var seen = (await FindLineAsync()).Version;
        await RewriteAsync("Buvo skanu!");

        Assert.Equal(DecisionResult.ChangedSince, await DecideAsync("Labai gardu", isAccepted: true, version: seen));
        Assert.Equal(DecisionResult.ChangedSince, await DecideAsync("Labai gardu", isAccepted: false, version: seen));
        Assert.Equal(["Skanu!"], (await FindPhraseAsync()).Alternatives);
    }

    [PostgresFact]
    public async Task ALineGetsNoMoreAnswersThanAnEditorCanWrite()
    {
        Assert.Equal(DecisionResult.TooMuch, await DecideAsync(new string('a', LineLimits.MostLetters), isAccepted: true));

        await RewriteAsync("Labai skanu!", [.. Enumerable.Range(0, LineLimits.MostTexts).Select(number => $"Skanu {number}!")]);
        Assert.Equal(DecisionResult.TooMuch, await DecideAsync("Labai gardu", isAccepted: true));
        Assert.Equal(DecisionResult.Done, await DecideAsync("Labai gardu", isAccepted: false));
    }

    private Task GiveAsync(params string[] answers) => GiveAsync(courseVersion: null, answers);

    /// <summary>Each answer comes from someone else.</summary>
    private async Task GiveAsync(int? courseVersion, params string[] answers)
    {
        foreach (var (index, answer) in answers.Index())
        {
            var exercise = index % 2 == 0 ? "typing" : "sentence";
            await SaveAsync(await FindLearnerAsync(), Tried(answer, exercise) with { CourseVersion = courseVersion });
        }
    }

    private static ItemAnswered Tried(string given, string exercise = "typing", string line = "p-skanu") =>
        Answered(line, isRight: false) with { Attempt = new Attempt(exercise, given) };

    private Task<AnswerReview> ReviewAsync() =>
        RunAsync<ReviewAnswers, AnswerReview>(review => review.ExecuteAsync(default));

    private async Task<DecisionResult> DecideAsync(
        string given, bool isAccepted, string line = "p-skanu", uint? version = null, Guid? by = null)
    {
        var decision = new NewDecision(
            line, version ?? (await FindLineAsync()).Version, given, isAccepted, by ?? Editor, Now);
        return await RunAsync<IWrongAnswers, DecisionResult>(answers => answers.DecideAsync(decision, default));
    }

    private async Task<Line> FindLineAsync() =>
        (await RunAsync<ICourseDraftStore, CourseDraft>(drafts => drafts.LoadAsync(default)))
            .Lines.Single(line => line.Id == "p-skanu");

    private async Task<Phrase> FindPhraseAsync() => (Phrase)(await FindLineAsync()).Content;

    private async Task RewriteAsync(string text, string[]? alternatives = null)
    {
        var line = await FindLineAsync();
        await RunAsync<ICourseEditor, EditResult>(editor => editor.RewriteAsync(
            new LineEdit(line.Id, line.Version, Editor, Now),
            new Phrase(text, "Very tasty!", alternatives ?? ["Skanu!"], ["kava"]),
            isHeld: false,
            default));
    }
}
