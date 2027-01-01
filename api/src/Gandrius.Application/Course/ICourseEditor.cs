using Gandrius.Application.Admin;
using Gandrius.Domain.Course;

namespace Gandrius.Application.Course;

/// <summary>
/// Changes to the draft by one person. Each is in the history. They reach learners with the next release, and only then
/// does something wrong stop them.
/// </summary>
public interface ICourseEditor
{
    Task<CourseSource> FindSourceAsync(CancellationToken cancellationToken);

    /// <summary>After Claude has written it, someone has to check it again, also when only a tip is new.</summary>
    Task<EditResult> RewriteAsync(LineEdit edit, LineContent content, bool isHeld, CancellationToken cancellationToken);

    /// <summary>
    /// Takes a line out of the course, or brings it back to where it was. Claude can't take out one that learners have had.
    /// </summary>
    Task<EditResult> TakeOutAsync(LineEdit edit, bool isOut, CancellationToken cancellationToken);

    /// <summary>Puts a new line at the end of a lesson, or of its Practice.</summary>
    /// <returns>Its id, or null when there's no such lesson.</returns>
    Task<string?> AddAsync(NewLine line, Author by, DateTimeOffset at, CancellationToken cancellationToken);

    /// <summary>
    /// Puts many new lines into one topic, all of them or none. They aren't ready yet, whoever wrote them. A line that its
    /// lesson has already isn't added again.
    /// </summary>
    /// <returns>
    /// For each of them its id, or null when it was there already. No list when the topic or one of the lessons isn't there.
    /// </returns>
    Task<IReadOnlyList<string?>?> AddManyAsync(
        string topicId, IReadOnlyList<PlacedLine> lines, Author by, DateTimeOffset at, CancellationToken cancellationToken);

    /// <summary>Takes the "not ready yet" from many lines. One that someone has changed since stays as it is.</summary>
    /// <returns>How many are ready now, also the ones that were already.</returns>
    Task<int> MarkReadyAsync(IReadOnlyList<LineEdit> edits, CancellationToken cancellationToken);

    /// <summary>Notes that a word is right, although the dictionary doesn't have it.</summary>
    Task AllowWordAsync(string word, Author by, DateTimeOffset at, CancellationToken cancellationToken);

    /// <summary>What was done to a line, with the newest first.</summary>
    Task<IReadOnlyList<LineEvent>> ListEventsAsync(string lineId, CancellationToken cancellationToken);

    /// <summary>For each line that someone has changed, the name of whoever did it last.</summary>
    Task<IReadOnlyDictionary<string, string>> FindLastEditorsAsync(CancellationToken cancellationToken);
}

/// <param name="Version">The one that was on the screen.</param>
public sealed record LineEdit(string LineId, uint Version, Author By, DateTimeOffset At);

/// <param name="Lesson">From 1.</param>
public sealed record NewLine(string TopicId, int Lesson, bool IsPractice, LineContent Content, bool IsHeld);

public enum EditResult
{
    Done,
    NotFound,

    /// <summary>Someone else has saved it since.</summary>
    ChangedSince,

    /// <summary>A release has had it, and then only a person can do this.</summary>
    OnlyByAPerson,
}

/// <param name="By">Their name in the panel. Null when their account was erased.</param>
/// <param name="IsWithClaude">Claude did it in their name.</param>
/// <param name="Changes">Empty when it was only added, held, taken out or brought back.</param>
/// <param name="Before">The whole line before it. Null when it was new.</param>
public sealed record LineEvent(
    LineEventKind Kind, DateTimeOffset At, string? By, bool IsWithClaude, IReadOnlyList<FieldChange> Changes, LineContent? Before);

public enum LineEventKind
{
    Added,
    Changed,
    TakenOut,
    BroughtBack,
}

/// <summary>Where the course is written.</summary>
public enum CourseSource
{
    /// <summary>Each deployment puts the course from the repository in the place of the draft.</summary>
    Git,

    /// <summary>The draft is the only one. The repository gets a copy.</summary>
    Panel,
}
