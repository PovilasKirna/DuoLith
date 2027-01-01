using Gandrius.Application.Admin;
using Gandrius.Application.Course;
using Gandrius.Domain.Course;
using Gandrius.Infrastructure.Admin;
using Gandrius.Infrastructure.Database;
using Microsoft.EntityFrameworkCore;

namespace Gandrius.Infrastructure.Course;

internal sealed class CourseEditor(GandriusDbContext database) : ICourseEditor
{
    private const int MostEvents = 50;

    public async Task<CourseSource> FindSourceAsync(CancellationToken cancellationToken) =>
        (await database.CourseSources.AsNoTracking().SingleAsync(cancellationToken)).Source;

    public Task<EditResult> RewriteAsync(
        LineEdit edit, LineContent content, bool isHeld, CancellationToken cancellationToken) =>
        EditAsync(
            edit,
            ChangeKind.LineChanged,
            line =>
            {
                if (edit.By.Key is not null && CourseJson.Write(line.Content) != CourseJson.Write(content))
                {
                    line.AskForNewCheck();
                }

                line.Rewrite(content);
                line.Hold(isHeld);
            },
            cancellationToken);

    public Task<EditResult> TakeOutAsync(LineEdit edit, bool isOut, CancellationToken cancellationToken) =>
        EditAsync(
            edit,
            isOut ? ChangeKind.LineTakenOut : ChangeKind.LineBroughtBack,
            line =>
            {
                if (isOut)
                {
                    line.TakeOut(edit.At);
                }
                else
                {
                    line.BringBack();
                }
            },
            cancellationToken);

    public Task<string?> AddAsync(NewLine line, Author by, DateTimeOffset at, CancellationToken cancellationToken) =>
        database.InLockedTransactionAsync(
            CourseDraftStore.DraftLock,
            async cancellation =>
            {
                var placed = new PlacedLine(line.Lesson, line.IsPractice, line.Content);
                if (await FindTopicForAsync(line.TopicId, [placed], cancellation) is not { } topic)
                {
                    return null;
                }

                var added = Append(topic, [placed], line.IsHeld, await ListAsync(cancellation), by, at);
                await database.SaveChangesAsync(cancellation);
                return added.Single();
            },
            cancellationToken);

    public Task<IReadOnlyList<string?>?> AddManyAsync(
        string topicId, IReadOnlyList<PlacedLine> lines, Author by, DateTimeOffset at, CancellationToken cancellationToken) =>
        database.InLockedTransactionAsync<IReadOnlyList<string?>?>(
            CourseDraftStore.DraftLock,
            async cancellation =>
            {
                if (await FindTopicForAsync(topicId, lines, cancellation) is not { } topic)
                {
                    return null;
                }

                var all = await ListAsync(cancellation);
                var isNew = topic.FindNew(lines, id => all.GetValueOrDefault(id)?.Content);
                var added = new Queue<string>(
                    Append(topic, [.. lines.Where((_, index) => isNew[index])], isHeld: true, all, by, at));
                await database.SaveChangesAsync(cancellation);
                return [.. isNew.Select(each => each ? added.Dequeue() : null)];
            },
            cancellationToken);

    public Task<int> MarkReadyAsync(IReadOnlyList<LineEdit> edits, CancellationToken cancellationToken) =>
        database.InLockedTransactionAsync(
            CourseDraftStore.DraftLock,
            async cancellation =>
            {
                var ids = edits.Select(edit => edit.LineId).ToList();
                var lines = await database.Lines.Where(line => ids.Contains(line.Id)).ToDictionaryAsync(line => line.Id, cancellation);
                foreach (var edit in edits)
                {
                    if (lines.GetValueOrDefault(edit.LineId) is { IsHeld: true } line && line.Version == edit.Version)
                    {
                        var before = LineState.Of(line);
                        line.Hold(isHeld: false);
                        database.Add(StoredChange.OfLine(
                            edit.At, edit.By, ChangeKind.LineChanged, line.Id, before, LineState.Of(line)));
                    }
                }

                await database.SaveChangesAsync(cancellation);
                return lines.Values.Count(line => !line.IsHeld);
            },
            cancellationToken);

    public Task AllowWordAsync(string word, Author by, DateTimeOffset at, CancellationToken cancellationToken) =>
        database.InLockedTransactionAsync(
            CourseDraftStore.DraftLock,
            async cancellation =>
            {
                var row = await database.Lexicons.SingleOrDefaultAsync(cancellation);
                if (row is null)
                {
                    row = new DraftLexicon(CourseLexicon.Empty);
                    database.Add(row);
                }

                if (!row.Lexicon.CheckedByHand.Contains(word))
                {
                    row.Lexicon = row.Lexicon with { CheckedByHand = [.. row.Lexicon.CheckedByHand, word] };
                    database.Add(StoredChange.OfWord(at, by, word));
                    await database.SaveChangesAsync(cancellation);
                }

                return true;
            },
            cancellationToken);

    public async Task<IReadOnlyList<LineEvent>> ListEventsAsync(string lineId, CancellationToken cancellationToken)
    {
        var rows = await (
            from change in database.Changes.AsNoTracking()
            where change.Subject == lineId && StoredChange.LineKinds.Contains(change.Kind)
            join member in database.Members on change.By equals member.LearnerId into members
            from member in members.DefaultIfEmpty()
            orderby change.Id descending
            select new { Change = change, Name = member == null ? null : member.Name })
            .Take(MostEvents).ToListAsync(cancellationToken);
        return
        [
            .. rows.Select(row => new LineEvent(
                KindOf(row.Change.Kind),
                row.Change.At,
                row.Name,
                IsWithClaude: row.Change.KeyId is not null,
                row.Change.ReadFieldChanges(),
                LineState.Read(row.Change.Before)?.Line)),
        ];
    }

    public async Task<IReadOnlyDictionary<string, string>> FindLastEditorsAsync(CancellationToken cancellationToken) =>
        (await (
            from change in database.Changes.AsNoTracking()
            where StoredChange.LineKinds.Contains(change.Kind)
                && !database.Changes.Any(later =>
                    later.Subject == change.Subject && later.Id > change.Id && StoredChange.LineKinds.Contains(later.Kind))
            join member in database.Members on change.By equals member.LearnerId
            join line in database.Lines on change.Subject equals line.Id
            select new { Line = line, change.After, member.Name }).ToListAsync(cancellationToken))
        // An import can have put something else in its place since then, and that isn't their text.
        .Where(row => LineState.Read(row.After)?.ToJson() == LineState.Of(row.Line).ToJson())
        .ToDictionary(row => row.Line.Id, row => row.Name);

    private Task<EditResult> EditAsync(
        LineEdit edit, ChangeKind kind, Action<Line> change, CancellationToken cancellationToken) =>
        database.InLockedTransactionAsync(
            CourseDraftStore.DraftLock,
            async cancellation =>
            {
                if (await database.Lines.SingleOrDefaultAsync(line => line.Id == edit.LineId, cancellation) is not { } line)
                {
                    return EditResult.NotFound;
                }

                var before = LineState.Of(line);
                change(line);

                // The answer to the first try can get lost. Then the same change comes again, with the version from before it.
                if (LineState.Of(line).ToJson() == before.ToJson())
                {
                    return EditResult.Done;
                }

                if (line.Version != edit.Version)
                {
                    return EditResult.ChangedSince;
                }

                // Nobody can release it in the meantime, because that needs the same lock.
                if (kind == ChangeKind.LineTakenOut && edit.By.Key is not null
                    && await database.HasReleasedLineAsync(line.Id, cancellation))
                {
                    return EditResult.OnlyByAPerson;
                }

                database.Add(StoredChange.OfLine(edit.At, edit.By, kind, line.Id, before, LineState.Of(line)));
                await database.SaveChangesAsync(cancellation);
                return EditResult.Done;
            },
            cancellationToken);

    private async Task<Topic?> FindTopicForAsync(
        string topicId, IReadOnlyList<PlacedLine> lines, CancellationToken cancellationToken) =>
        await database.Topics.SingleOrDefaultAsync(topic => topic.Id == topicId, cancellationToken) is { } topic
        && topic.HasRoomFor(lines) ? topic : null;

    private Task<Dictionary<string, Line>> ListAsync(CancellationToken cancellationToken) =>
        database.Lines.AsNoTracking().ToDictionaryAsync(line => line.Id, cancellationToken);

    /// <param name="all">Every line of the course. A new one can't have the id of any of them.</param>
    /// <returns>The ids of the new lines.</returns>
    private List<string> Append(
        Topic topic, IReadOnlyList<PlacedLine> lines, bool isHeld, Dictionary<string, Line> all, Author by, DateTimeOffset at)
    {
        var taken = all.Keys.ToHashSet();
        var next = all.Values.Where(line => line.TopicId == topic.Id).Select(line => line.Position + 1).DefaultIfEmpty(0).Max();
        List<string> added = [];
        foreach (var (lesson, isPractice, content) in lines)
        {
            var line = new Line(CourseId.ForLine(topic.LevelNumber, content, taken.Contains), topic.Id, next++, content);
            line.Hold(isHeld);
            taken.Add(line.Id);
            topic.Append(line.Id, lesson, isPractice);
            database.Add(line);
            database.Add(StoredChange.OfLine(at, by, ChangeKind.LineAdded, line.Id, before: null, LineState.Of(line)));
            added.Add(line.Id);
        }

        return added;
    }

    private static LineEventKind KindOf(ChangeKind kind) => kind switch
    {
        ChangeKind.LineAdded => LineEventKind.Added,
        ChangeKind.LineTakenOut => LineEventKind.TakenOut,
        ChangeKind.LineBroughtBack => LineEventKind.BroughtBack,
        _ => LineEventKind.Changed,
    };
}
