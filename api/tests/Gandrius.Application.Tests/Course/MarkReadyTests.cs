using Gandrius.Application.Admin;
using Gandrius.Application.Checks;
using Gandrius.Application.Course;
using Gandrius.Application.Recordings;
using Gandrius.Domain.Course;
using Gandrius.Tests.Support;

namespace Gandrius.Application.Tests.Course;

public sealed class MarkReadyTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 31, 12, 0, 0, TimeSpan.Zero);
    private readonly CourseDraft _draft = SmallCourse.Create();
    private readonly FewChecks _checks = new();
    private readonly SeenEditor _editor = new();

    [Fact]
    public async Task OnlyALineWhoseTextIsRightBecomesReady()
    {
        Say("w-kava", isRight: true);

        Assert.Equal(1, await MarkAsync("maistas", "w-kava", "p-skanu"));
        Assert.Equal(["w-kava"], _editor.Marked);
    }

    [Fact]
    public async Task TheLastCheckCounts()
    {
        Say("w-kava", isRight: true);
        Say("w-kava", isRight: false);
        Say("p-skanu", isRight: false);
        Say("p-skanu", isRight: true);

        await MarkAsync("maistas", "w-kava", "p-skanu");
        Assert.Equal(["p-skanu"], _editor.Marked);
    }

    [Fact]
    public async Task ACheckOfTheSoundOrOfAnOlderTextIsNotEnough()
    {
        Say("w-kava", isRight: true, CheckSubject.Sound);
        Say("p-skanu", isRight: true);
        _draft.Lines.Single(line => line.Id == "p-skanu").Rewrite(new Phrase("Labai skanu.", "Very tasty.", [], []));

        await MarkAsync("maistas", "w-kava", "p-skanu");
        Assert.Empty(_editor.Marked);
    }

    [Fact]
    public async Task ALineWithAProblemStays()
    {
        Say("w-kava", isRight: true);

        await MarkAsync(new FakeGrammar("kava"), "maistas", "w-kava");
        Assert.Empty(_editor.Marked);
    }

    [Fact]
    public async Task ALineOfAnotherTopicOrOneThatIsOutStays()
    {
        Say("w-kava", isRight: true);

        await MarkAsync("planas", "w-kava");
        _draft.Lines.Single(line => line.Id == "w-kava").TakeOut(Now);
        await MarkAsync("maistas", "w-kava");

        Assert.Empty(_editor.Marked);
        Assert.Null(await MarkAsync("nothing", "w-kava"));
    }

    private void Say(string id, bool isRight, CheckSubject subject = CheckSubject.Text)
    {
        var content = _draft.Lines.Single(line => line.Id == id).Content;
        var hash = CheckedText.HashOf(content.ToWrittenText(), content.Translation);
        _checks.Said.Insert(0, new LatestCheck(new Check(Guid.NewGuid(), id, subject, hash, isRight, null, Now), Guid.NewGuid(), "Ona"));
    }

    private Task<int?> MarkAsync(string topicId, params string[] ids) => MarkAsync(new FakeGrammar(), topicId, ids);

    private Task<int?> MarkAsync(FakeGrammar grammar, string topicId, params string[] ids) =>
        new MarkReady(
            new CompareDraft(new InMemoryDraftStore(_draft), new InMemoryReleaseStore(), new CourseChecker(grammar)), _checks, _editor)
            .ExecuteAsync(topicId, [.. ids.Select(id => new LineEdit(id, 0, Guid.Empty, Now))], CancellationToken.None);

    private sealed class FewChecks : ICheckStore
    {
        /// <summary>The newest first.</summary>
        public List<LatestCheck> Said { get; } = [];

        public Task<IReadOnlyList<LatestCheck>> ListLatestAsync(CancellationToken cancellationToken) =>
            Task.FromResult<IReadOnlyList<LatestCheck>>(Said);

        public Task<IReadOnlyList<Check>> ListWrongSoundsAsync(CancellationToken cancellationToken) =>
            throw new NotSupportedException();

        public Task SaveAsync(
            Guid by, IReadOnlyList<Check> checks, IReadOnlyList<Guid> takenBack, IReadOnlyDictionary<Guid, SoundPlace> chosenFor, DateTimeOffset at, CancellationToken cancellationToken) =>
            throw new NotSupportedException();
    }

    private sealed class SeenEditor : ICourseEditor
    {
        public IReadOnlyList<string> Marked { get; private set; } = [];

        public Task<int> MarkReadyAsync(IReadOnlyList<LineEdit> edits, CancellationToken cancellationToken)
        {
            Marked = [.. edits.Select(edit => edit.LineId)];
            return Task.FromResult(edits.Count);
        }

        public Task<CourseSource> FindSourceAsync(CancellationToken cancellationToken) => throw new NotSupportedException();

        public Task<EditResult> RewriteAsync(LineEdit edit, LineContent content, bool isHeld, CancellationToken cancellationToken) =>
            throw new NotSupportedException();

        public Task<EditResult> TakeOutAsync(LineEdit edit, bool isOut, CancellationToken cancellationToken) =>
            throw new NotSupportedException();

        public Task<string?> AddAsync(NewLine line, Author by, DateTimeOffset at, CancellationToken cancellationToken) =>
            throw new NotSupportedException();

        public Task<IReadOnlyList<string?>?> AddManyAsync(
            string topicId, IReadOnlyList<PlacedLine> lines, Author by, DateTimeOffset at, CancellationToken cancellationToken) =>
            throw new NotSupportedException();

        public Task AllowWordAsync(string word, Author by, DateTimeOffset at, CancellationToken cancellationToken) =>
            throw new NotSupportedException();

        public Task<IReadOnlyList<LineEvent>> ListEventsAsync(string lineId, CancellationToken cancellationToken) =>
            throw new NotSupportedException();

        public Task<IReadOnlyDictionary<string, string>> FindLastEditorsAsync(CancellationToken cancellationToken) =>
            throw new NotSupportedException();
    }
}
