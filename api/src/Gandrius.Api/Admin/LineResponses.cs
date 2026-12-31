using System.ComponentModel;
using System.Diagnostics.CodeAnalysis;
using System.Text.Json.Serialization;
using Gandrius.Api.Course;
using Gandrius.Application.Course;
using Gandrius.Application.Recordings;
using Gandrius.Domain.Course;

namespace Gandrius.Api.Admin;

/// <param name="Topics">In the order of the path.</param>
internal sealed record AdminLines(IReadOnlyList<AdminTopic> Topics, IReadOnlyList<AdminLine> Lines);

/// <param name="Lessons">Line ids of each New step.</param>
/// <param name="Practice">Line ids of the sentences to practise after each New step, or nothing.</param>
/// <param name="Problems">What's wrong with its lessons, and would stop a release.</param>
internal sealed record AdminTopic(
    string Id,
    string Name,
    string Translation,
    string Grammar,
    int Level,
    IReadOnlyList<IReadOnlyList<string>> Lessons,
    IReadOnlyList<IReadOnlyList<string>> Practice,
    IReadOnlyList<string> Problems);

internal sealed record AdminLine(
    string Id,
    [property: Description("The topic that teaches it. Lessons of others can use it too.")] string TopicId,
    AdminLineKind Kind,
    [property: Description("With the right ending when it's a drill, or with the gap as it's written when the rules can't fill it.")]
    string Lt,
    string En,
    [property: Description("Changes with either side of the line. A check of the text names it.")] string TextHash,
    [property: Description("What learners hear now. Null when the line is silent.")] Recording? Recording,
    [property: Description("How many recordings are newer than that one, for someone to choose from.")] int NewRecordings,
    [property: Description("Compared with what learners have now.")] LineChange Change,
    [property: Description("What would stop a release.")] IReadOnlyList<string> Problems);

internal enum AdminLineKind
{
    Word,
    Phrase,
    Drill,
}

/// <param name="Finished">As learners will get it. Null when the grammar rules can't finish it.</param>
/// <param name="Live">As learners get it now. Null when they don't have it.</param>
internal sealed record LineResponse(
    string Id,
    string TopicId,
    WrittenLine Written,
    Item? Finished,
    Item? Live,
    LineChange Change,
    IReadOnlyList<LineProblem> Problems,
    IReadOnlyList<LineUse> UsedIn);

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
internal abstract record WrittenLine(string En)
{
    public const string Limits = "A line has text on both sides, at most 200 letters in each, and at most 20 answers or tiles.";
    private const int MostLetters = 200;
    private const int MostTexts = 20;

    /// <summary>False when something is empty or much too long. What it says can still be wrong.</summary>
    public bool TryRead([NotNullWhen(true)] out LineContent? content)
    {
        var texts = Texts.Append(En).ToList();
        content = texts.All(text => !string.IsNullOrWhiteSpace(text) && text.Length <= MostLetters && !text.Contains('\0', StringComparison.Ordinal))
            && Lists.All(list => list.Count <= MostTexts)
            ? ToContent()
            : null;
        return content is not null;
    }

    protected abstract IEnumerable<string> Texts { get; }

    protected virtual IEnumerable<IReadOnlyCollection<object?>> Lists => [];

    protected abstract LineContent ToContent();

    /// <summary>Without spaces around it, and with č as one letter, however it was typed.</summary>
    protected static string Tidy(string text) => text.Trim().Normalize();
}

internal sealed record WrittenWord(string Lt, string En) : WrittenLine(En)
{
    protected override IEnumerable<string> Texts => [Lt];

    protected override LineContent ToContent() => new Domain.Course.Word(Tidy(Lt), Tidy(En));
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
internal sealed record HandDrill(string Lt, string En, IReadOnlyList<Course.DrillOption> Options, string Tip) : WrittenLine(En)
{
    // The framework lets a null through inside a list. As an empty text it's refused.
    protected override IEnumerable<string> Texts =>
        [Lt, Tip, .. Options.SelectMany(option => new[] { option?.Text ?? "", option?.Name ?? "-" })];

    protected override IEnumerable<IReadOnlyCollection<object?>> Lists => [Options];

    protected override LineContent ToContent() => new WrittenDrill(
        Tidy(Lt), Tidy(En), [.. Options.Select(option => new Domain.Course.DrillOption(Tidy(option.Text), option.Name))], Tidy(Tip));
}

/// <param name="Frame">Names a word and a form: "Kava be {cukrus:gen}."</param>
/// <param name="Avoid">Cases that would also be right here, so they can't be wrong options.</param>
internal sealed record FrameDrill(string Frame, string En, string Rule, IReadOnlyList<string> Avoid) : WrittenLine(En)
{
    protected override IEnumerable<string> Texts => [Frame, Rule, .. Avoid];

    protected override IEnumerable<IReadOnlyCollection<object?>> Lists => [Avoid];

    protected override LineContent ToContent() => new FramedDrill(Tidy(Frame), Tidy(En), Tidy(Rule), Avoid);
}
