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

    public Task<string?> AddAsync(NewLine line, Guid by, DateTimeOffset at, CancellationToken cancellationToken) =>
        database.InLockedTransactionAsync(
            CourseDraftStore.DraftLock,
            async cancellation =>
            {
                var topic = await database.Topics.SingleOrDefaultAsync(topic => topic.Id == line.TopicId, cancellation);
                if (topic is null || line.Lesson < 1 || line.Lesson > topic.Lessons.Count)
                {
                    return null;
                }

                var taken = (await database.Lines.Select(each => each.Id).ToListAsync(cancellation)).ToHashSet();
                var id = CourseId.ForLine(topic.LevelNumber, line.Content, taken.Contains);
                var last = await database.Lines.Where(each => each.TopicId == topic.Id)
                    .MaxAsync(each => (int?)each.Position, cancellation);
                var added = new Line(id, topic.Id, last + 1 ?? 0, line.Content);
                added.Hold(line.IsHeld);
                database.Add(added);
                if (line.IsPractice)
                {
                    topic.ArrangePractice(WithLast(
                        topic.Practice.Count > 0 ? topic.Practice : [.. topic.Lessons.Select(_ => Array.Empty<string>())],
                        line.Lesson,
                        id));
                }
                else
                {
                    topic.ArrangeLessons(WithLast(topic.Lessons, line.Lesson, id));
                }

                database.Add(StoredChange.OfLine(at, by, ChangeKind.LineAdded, id, before: null, LineState.Of(added)));
                await database.SaveChangesAsync(cancellation);
                return id;
            },
            cancellationToken);

    public Task AllowWordAsync(string word, Guid by, DateTimeOffset at, CancellationToken cancellationToken) =>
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

                database.Add(StoredChange.OfLine(edit.At, edit.By, kind, line.Id, before, LineState.Of(line)));
                await database.SaveChangesAsync(cancellation);
                return EditResult.Done;
            },
            cancellationToken);

    private static IReadOnlyList<IReadOnlyList<string>> WithLast(
        IReadOnlyList<IReadOnlyList<string>> lists, int lesson, string id) =>
        [.. lists.Select((ids, index) => index == lesson - 1 ? [.. ids, id] : ids)];

    private static LineEventKind KindOf(ChangeKind kind) => kind switch
    {
        ChangeKind.LineAdded => LineEventKind.Added,
        ChangeKind.LineTakenOut => LineEventKind.TakenOut,
        ChangeKind.LineBroughtBack => LineEventKind.BroughtBack,
        _ => LineEventKind.Changed,
    };
}
