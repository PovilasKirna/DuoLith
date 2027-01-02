using System.ComponentModel;
using System.Diagnostics.CodeAnalysis;
using System.Text.Json.Serialization;
using Gandrius.Api.Course;
using Gandrius.Application.Course;
using Gandrius.Application.Recordings;
using Gandrius.Domain.Course;

namespace Gandrius.Api.Admin;

/// <param name="Topics">In the order of the path.</param>
internal sealed record AdminLines(IReadOnlyList<AdminTopic> Topics, IReadOnlyList<AdminLine> Lines, EditingState Editing);

/// <param name="Lessons">Line ids of each New step.</param>
/// <param name="Practice">Line ids of the sentences to practise after each New step, or nothing.</param>
/// <param name="State">Whether learners have it.</param>
/// <param name="Problems">What's wrong with its lessons, and would stop a release.</param>
internal sealed record AdminTopic(
    string Id,
    string Name,
    string Translation,
    string Grammar,
    int Level,
    IReadOnlyList<IReadOnlyList<string>> Lessons,
    IReadOnlyList<IReadOnlyList<string>> Practice,
    TopicState State,
    IReadOnlyList<string> Problems);

internal sealed record AdminLine(
    string Id,
    [property: Description("The topic that teaches it. Lessons of others can use it too.")] string TopicId,
    [property: Description("Another one after each change.")] uint Version,
    AdminLineKind Kind,
    [property: Description("With the right ending when it's a drill, or with the gap as it's written when the rules can't fill it.")]
    string Lt,
    string En,
    [property: Description("Changes with either side of the line. A check of the text names it.")] string TextHash,
    [property: Description("What learners hear now. Null when the line is silent.")] Recording? Recording,
    [property: Description("How many recordings are newer than that one, for someone to choose from.")] int NewRecordings,
    [property: Description("The last of those. Null when there are none.")] Recording? Newest,
    [property: Description("Compared with what learners have now.")] LineChange Change,
    [property: Description("Not ready yet, so the next release leaves it as it is.")] bool IsHeld,
    [property: Description("Taken out of the course. Lessons still say where it was.")] bool IsOut,
    [property: Description("What would stop a release.")] IReadOnlyList<string> Problems,
    [property: Description("Only for a talk, which has no recording of its own.")] AdminTalk? Talk);

internal sealed record AdminTalk(
    IReadOnlyList<AdminTurn> Turns,
    [property: Description("As learners get them. None while the talk has a problem.")] IReadOnlyList<Course.TalkQuestion> Questions);

/// <param name="Voice">Null while nobody in the talk has that name, or a voice that there is.</param>
/// <param name="Recording">What learners hear now: the one that was chosen for talks, or the usual one of the text if it has this voice.</param>
/// <param name="NewRecordings">How many in this voice are newer than that one, for someone to choose from.</param>
/// <param name="Newest">The last of those. Null when there are none.</param>
internal sealed record AdminTurn(
    string Who, string Lt, string En, Voice? Voice, Recording? Recording, int NewRecordings, Recording? Newest);

internal enum AdminLineKind
{
    Word,
    Phrase,
    Drill,
    Table,
    Pair,
    Number,
    Talk,
}

/// <param name="Version">To send back with a change, so that nobody writes over someone else's.</param>
/// <param name="Finished">As learners will get it. Null when the grammar rules can't finish it.</param>
/// <param name="Live">As learners get it now. Null when they don't have it.</param>
internal sealed record LineResponse(
    string Id,
    string TopicId,
    uint Version,
    WrittenLine Written,
    bool IsHeld,
    bool IsOut,
    Item? Finished,
    Item? Live,
    LineChange Change,
    IReadOnlyList<LineProblem> Problems,
    IReadOnlyList<LineUse> UsedIn,
    IReadOnlyList<LineEventResponse> History,
    EditingState Editing);

/// <param name="By">Their name in the panel. Null when their account was erased.</param>
/// <param name="IsWithClaude">Claude did it in their name.</param>
/// <param name="Changes">Empty when only something else about the line changed.</param>
/// <param name="Before">The whole line before it, to go back to. Null when it was new.</param>
internal sealed record LineEventResponse(
    LineEventKind Kind, DateTimeOffset At, string? By, bool IsWithClaude, IReadOnlyList<FieldChange> Changes, WrittenLine? Before);

/// <param name="Lesson">From 1.</param>
/// <param name="IsPractice">Among the Practice sentences after that lesson, not in the lesson itself.</param>
internal sealed record LineUse(string TopicId, int Lesson, bool IsPractice);

/// <param name="UnknownWord">Set when the dictionary doesn't have it.</param>
/// <param name="Suggestions">Words that it does have, and that only differ in the marks on the letters.</param>
internal sealed record LineProblem(string Message, string? UnknownWord, IReadOnlyList<string> Suggestions);

internal sealed record PreviewRequest(string Id, WrittenLine Line);

/// <param name="Finished">Null when the grammar rules can't finish it.</param>
internal sealed record LinePreview(Item? Finished, IReadOnlyList<LineProblem> Problems);

/// <summary>A line as an editor writes it. For an ending drill, that's before the grammar rules have seen it.</summary>
[JsonPolymorphic(TypeDiscriminatorPropertyName = "kind")]
[JsonDerivedType(typeof(WrittenWord), "word")]
[JsonDerivedType(typeof(WrittenPhrase), "phrase")]
[JsonDerivedType(typeof(HandDrill), "drill")]
[JsonDerivedType(typeof(FrameDrill), "frame")]
[JsonDerivedType(typeof(WrittenTable), "table")]
[JsonDerivedType(typeof(WrittenPair), "pair")]
[JsonDerivedType(typeof(WrittenNumber), "number")]
[JsonDerivedType(typeof(WrittenTalk), "talk")]
internal abstract record WrittenLine(string En)
{
    public const string Limits = "A line has text on both sides, at most 200 letters in each, and at most 20 answers or tiles.";

    /// <summary>False when something is empty or much too long. What it says can still be wrong.</summary>
    public bool TryRead([NotNullWhen(true)] out LineContent? content)
    {
        var texts = Texts.Append(En).ToList();
        content = texts.All(text => !string.IsNullOrWhiteSpace(text) && text.Length <= LineLimits.MostLetters && !text.Contains('\0', StringComparison.Ordinal))
            && Lists.All(list => list.Count <= LineLimits.MostTexts)
            ? ToContent()
            : null;
        return content is not null;
    }

    protected abstract IEnumerable<string> Texts { get; }

    protected virtual IEnumerable<IReadOnlyCollection<object?>> Lists => [];

    protected abstract LineContent ToContent();

    /// <summary>Without spaces around it, and with č as one letter, however it was typed.</summary>
    protected static string Tidy(string text) => text.Trim().Normalize();

    /// <summary>A text that nobody has to write, or nothing.</summary>
    protected static IEnumerable<string> IfWritten(string? text) => string.IsNullOrWhiteSpace(text) ? [] : [text];

    protected static string? TidyIfWritten(string? text) => IfWritten(text).Select(Tidy).SingleOrDefault();
}

/// <param name="Syllables">With the louder one in capitals: "šy-KREP-šis". Null or empty when nobody has said it yet.</param>
internal sealed record WrittenWord(string Lt, string En, string? Syllables = null) : WrittenLine(En)
{
    protected override IEnumerable<string> Texts => [Lt, .. IfWritten(Syllables)];

    protected override LineContent ToContent() =>
        new Domain.Course.Word(Tidy(Lt), Tidy(En), TidyIfWritten(Syllables));
}

internal sealed record WrittenPhrase(
    string Lt, string En, IReadOnlyList<string> Alternatives, IReadOnlyList<string> Decoys) : WrittenLine(En)
{
    protected override IEnumerable<string> Texts => [Lt, .. Alternatives, .. Decoys];

    protected override IEnumerable<IReadOnlyCollection<object?>> Lists => [Alternatives, Decoys];

    protected override LineContent ToContent() => new Domain.Course.Phrase(
        Tidy(Lt), Tidy(En), [.. Alternatives.Select(Tidy)], [.. Decoys.Select(Tidy)]);
}

/// <param name="Lt">Holds the answer in square brackets: "Kava be cukr[aus]."</param>
/// <param name="Syllables">Of the word with the answer, like those of a <see cref="WrittenWord"/>.</param>
internal sealed record HandDrill(
    string Lt, string En, IReadOnlyList<Course.DrillOption> Options, string Tip, string? Syllables = null) : WrittenLine(En)
{
    // The framework lets a null through inside a list. As an empty text it's refused.
    protected override IEnumerable<string> Texts =>
        [Lt, Tip, .. Options.SelectMany(option => new[] { option?.Text ?? "", option?.Name ?? "-" }), .. IfWritten(Syllables)];

    protected override IEnumerable<IReadOnlyCollection<object?>> Lists => [Options];

    protected override LineContent ToContent() => new WrittenDrill(
        Tidy(Lt),
        Tidy(En),
        [.. Options.Select(option => new Domain.Course.DrillOption(Tidy(option.Text), option.Name))],
        Tidy(Tip),
        TidyIfWritten(Syllables));
}

/// <param name="Frame">Names a word and a form: "Kava be {cukrus:gen}."</param>
/// <param name="Avoid">Cases that would also be right here, so they can't be wrong options.</param>
/// <param name="Syllables">As in a <see cref="HandDrill"/>.</param>
internal sealed record FrameDrill(
    string Frame, string En, string Rule, IReadOnlyList<string> Avoid, string? Syllables = null) : WrittenLine(En)
{
    protected override IEnumerable<string> Texts => [Frame, Rule, .. Avoid, .. IfWritten(Syllables)];

    protected override IEnumerable<IReadOnlyCollection<object?>> Lists => [Avoid];

    protected override LineContent ToContent() => new FramedDrill(
        Tidy(Frame), Tidy(En), Tidy(Rule), Avoid, TidyIfWritten(Syllables));
}

/// <param name="Lt">The verb as a dictionary has it: "gerti".</param>
/// <param name="Form">The time of the table, as in a frame: "prs".</param>
internal sealed record WrittenTable(string Lt, string En, string Form) : WrittenLine(En)
{
    protected override IEnumerable<string> Texts => [Lt, Form];

    protected override LineContent ToContent() => new Domain.Course.Table(Tidy(Lt), Tidy(En), Tidy(Form));
}

/// <param name="Lt">The one it's done to stands in square brackets: "[Šunį] mato katė."</param>
/// <param name="En">The verb stands in square brackets: "The cat [sees] the dog."</param>
/// <param name="Who">The line of the word whose picture does it.</param>
/// <param name="Whom">The line of the word for the other picture.</param>
internal sealed record WrittenPair(string Lt, string En, string Who, string Whom) : WrittenLine(En)
{
    protected override IEnumerable<string> Texts => [Lt, Who, Whom];

    protected override LineContent ToContent() => new Domain.Course.Pair(Tidy(Lt), Tidy(En), Tidy(Who), Tidy(Whom));
}

/// <param name="Shows">What it means, in digits: "15 €", "3:30" or "15".</param>
internal sealed record WrittenNumber(string Lt, string En, string Shows) : WrittenLine(En)
{
    protected override IEnumerable<string> Texts => [Lt, Shows];

    protected override LineContent ToContent() => new Domain.Course.Number(Tidy(Lt), Tidy(En), Tidy(Shows));
}

/// <param name="En">What it's called: "At the café".</param>
internal sealed record WrittenTalk(
    string En,
    IReadOnlyList<Course.TalkPerson> People,
    IReadOnlyList<Course.TalkTurn> Turns,
    IReadOnlyList<WrittenQuestion> Questions) : WrittenLine(En)
{
    // A null that got into a list is refused, as in a drill.
    protected override IEnumerable<string> Texts =>
    [
        .. People.SelectMany(person => new[] { person?.Name ?? "", person?.Voice ?? "" }),
        .. Turns.SelectMany(turn => new[] { turn?.Who ?? "", turn?.Lt ?? "", turn?.En ?? "" }),
        .. Questions.SelectMany(question => question?.Texts ?? [""]),
    ];

    protected override IEnumerable<IReadOnlyCollection<object?>> Lists =>
        [People, Turns, Questions, .. Questions.Select(question => question?.Wrong ?? [])];

    protected override LineContent ToContent() => new Domain.Course.Talk(
        Tidy(En),
        [.. People.Select(person => new Domain.Course.TalkPerson(Tidy(person.Name), Tidy(person.Voice)))],
        [.. Turns.Select(turn => new Domain.Course.TalkTurn(Tidy(turn.Who), Tidy(turn.Lt), Tidy(turn.En)))],
        [
            .. Questions.Select<WrittenQuestion, Domain.Course.TalkQuestion>(question => question.ReplyTo is { } line
                ? new ReplyQuestion(line, [.. question.Wrong.Select(Tidy)])
                : new MeaningQuestion(Tidy(question.Question!), Tidy(question.Answer!), [.. question.Wrong.Select(Tidy)])),
        ]);
}

/// <param name="ReplyTo">The line before the one that's asked for, from 1. Null for a question about the talk.</param>
/// <param name="Question">In English. It doesn't count when a line is asked for, and neither does the answer.</param>
internal sealed record WrittenQuestion(
    IReadOnlyList<string> Wrong, int? ReplyTo = null, string? Question = null, string? Answer = null)
{
    internal IEnumerable<string> Texts => ReplyTo is null ? [Question ?? "", Answer ?? "", .. Wrong] : Wrong;
}
