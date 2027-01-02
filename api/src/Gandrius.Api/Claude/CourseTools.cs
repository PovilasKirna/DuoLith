using System.ComponentModel;
using Gandrius.Api.Admin;
using Gandrius.Application.Course;
using Gandrius.Domain.Course;
using ModelContextProtocol;
using ModelContextProtocol.Server;

namespace Gandrius.Api.Claude;

/// <summary>What Claude can read. None of it changes anything.</summary>
internal sealed class CourseTools(
    CompareDraft compare, ReadChecks checks, ReviewRelease review, PreviewList preview, ICourseGrammar grammar, CourseEditing editing)
{
    [McpServerTool(Name = "get_course", Title = "See the course", ReadOnly = true, OpenWorld = false)]
    [Description(
        "Every topic of the draft in the order of the path, without its lines. "
        + "\"state\" is live (learners have it), ready (they get it with the next release) or waiting (some of it isn't ready). "
        + "\"notReady\" counts the lines that still wait for a person. \"editing\" says whether the course can be changed here: "
        + "on, until-deployment (a test site, where the next deployment undoes every change) or off.")]
    public async Task<CourseSummary> GetCourseAsync(CancellationToken cancellationToken)
    {
        var compared = await compare.ExecuteAsync(cancellationToken);
        var linesOf = compared.Lines.Where(line => line.Written.TakenOutAt is null).ToLookup(line => line.Written.TopicId);
        return new CourseSummary(
            await editing.FindStateAsync(cancellationToken),
            [
                .. compared.Draft.Topics.Select(topic => new TopicSummary(
                    topic.Id,
                    topic.LevelNumber,
                    topic.Description.Name,
                    topic.Description.Translation,
                    compared.StateOf(topic.Id),
                    topic.Lessons.Count,
                    linesOf[topic.Id].Count(),
                    linesOf[topic.Id].Count(line => line.Written.IsHeld))),
            ]);
    }

    [McpServerTool(Name = "get_topic", Title = "See a topic", ReadOnly = true, OpenWorld = false)]
    [Description(
        "One topic with all its lines, as an editor writes them. \"after\" is the topic before it in its level, and is left out for the first. "
        + "Of each line: \"learners\" is what the next release does to it once it's ready (none means that they have it like this already), "
        + "\"reads\" is a drill with its ending filled in, and \"check\" is what a person said about the text as it is now: right, wrong, or nothing yet. "
        + "\"sound\" is the same about the recording that learners hear, or of a talk about all of them, and get_sounds says more. "
        + "\"note\" and \"soundNote\" are what's wrong, in their words. "
        + "\"topicId\" is there when another topic teaches the line. \"unplaced\" has lines that none of its lessons uses.")]
    public async Task<TopicDetails> GetTopicAsync(
        [Description("From get_course.")] string id, CancellationToken cancellationToken)
    {
        var compared = await compare.ExecuteAsync(cancellationToken);
        if (compared.Draft.Topics.FirstOrDefault(topic => topic.Id == id) is not { } topic)
        {
            throw NoTopic(id);
        }

        var said = await checks.ExecuteAsync(compared.Lines, cancellationToken);
        var lines = compared.Lines.ToDictionary(line => line.Written.Id);
        var plan = TopicPlan.Of(topic, compared.Draft.Topics);
        var state = compared.StateOf(id);
        var placed = topic.Lessons.Concat(topic.Practice).SelectMany(ids => ids).ToHashSet();
        var unplaced = compared.Lines.Select(line => line.Written)
            .Where(line => line.TopicId == id && !placed.Contains(line.Id)).Select(line => line.Id).ToList();
        return new TopicDetails(
            id,
            plan.Level,
            plan.After,
            plan.Name,
            plan.Translation,
            plan.Grammar,
            state,
            [
                .. topic.Lessons.Select((ids, index) => new LessonDetails(
                    index + 1, ReadAll(ids), ReadAll(topic.Practice.ElementAtOrDefault(index) ?? []))),
            ],
            unplaced.Count == 0 ? null : ReadAll(unplaced),
            // An empty lesson is no mistake while a new topic is being written. It stays out of the release.
            state == TopicState.Waiting
                ? []
                : [.. compared.Problems.Where(problem => problem.Id == id).Select(problem => problem.Message)]);

        IReadOnlyList<LineDetails> ReadAll(IReadOnlyList<string> ids) =>
            [
                .. ids.Select(lines.GetValueOrDefault).OfType<ComparedLine>()
                    .Select(line => LineDetails.Of(line, said, seenIn: id)),
            ];
    }

    [McpServerTool(Name = "get_rules", Title = "See the drill rules", ReadOnly = true, OpenWorld = false)]
    [Description(
        "What an ending drill of the kind \"frame\" can teach. Its \"rule\" is one of these names, and its \"frame\" names a word and a form, "
        + "such as \"Kava be {cukrus:gen}.\" The grammar rules then make the answer, the wrong choices and the tip.")]
    public IReadOnlyList<DrillRule> GetRules() => grammar.Rules;

    [McpServerTool(Name = "get_next_release", Title = "See the next release", ReadOnly = true, OpenWorld = false)]
    [Description(
        "What the next release would change for learners, counted for each topic, and the problems that stop it. "
        + "\"waiting\" lines stay out of it, because they or their new topic aren't ready. Only a person can release.")]
    public async Task<ReleaseDetails> GetNextReleaseAsync(CancellationToken cancellationToken)
    {
        var next = await review.ExecuteAsync(cancellationToken);
        return ReleaseDetails.Of(next, review.Compare(next));
    }

    [McpServerTool(Name = "try_lines", Title = "Try lines", ReadOnly = true, OpenWorld = false)]
    [Description(
        "What the grammar rules and the dictionary make of a list of lines for a topic that's there. It saves nothing. "
        + "The answer only names the lines with a problem, and the ones that their lesson has already, by their place in the list from 1. "
        + "A line can use words that other lines of the list teach. " + SentLines.Format)]
    public async Task<TriedLines> TryLinesAsync(
        [Description("From get_course.")] string topicId,
        [Description(SentLines.Limits)] IReadOnlyList<LineInList> lines,
        CancellationToken cancellationToken)
    {
        var placed = SentLines.Read(lines);
        if (await preview.ExecuteAsync(topicId, placed, cancellationToken) is not { } tried)
        {
            throw NoPlace(topicId);
        }

        return TriedLines.Of(placed, tried, grammar);
    }

    public static McpException NoTopic(string id) => new($"There's no topic \"{id}\". get_course has the ids.");

    public static McpException NoPlace(string topicId) =>
        new($"Nothing was done. There's no topic \"{topicId}\", or it doesn't have all these lessons. get_topic shows them.");
}

internal sealed record CourseSummary(EditingState Editing, IReadOnlyList<TopicSummary> Topics);

internal sealed record TopicSummary(
    string Id, int Level, string Name, string Translation, TopicState State, int Lessons, int Lines, int NotReady);

/// <param name="Unplaced">Its lines that none of its lessons has. Null without any.</param>
internal sealed record TopicDetails(
    string Id,
    int Level,
    string? After,
    string Name,
    string Translation,
    string Grammar,
    TopicState State,
    IReadOnlyList<LessonDetails> Lessons,
    IReadOnlyList<LineDetails>? Unplaced,
    IReadOnlyList<string> Problems);

internal sealed record LessonDetails(int Lesson, IReadOnlyList<LineDetails> Lines, IReadOnlyList<LineDetails> Practice);

internal sealed record LineDetails(
    string Id,
    uint Version,
    string? TopicId,
    WrittenLine Written,
    string? Reads,
    LineChange Learners,
    bool IsReady,
    bool? IsOut,
    string? Check,
    string? Note,
    string? Sound,
    string? SoundNote,
    IReadOnlyList<string>? Problems)
{
    /// <param name="said">What people said about the lines.</param>
    /// <param name="seenIn">The topic that someone is looking at. Null without one.</param>
    public static LineDetails Of(ComparedLine line, LineChecks said, string? seenIn = null)
    {
        var written = line.Written;
        var check = said.OfText(line);
        var sound = said.OfSound(line);
        return new LineDetails(
            written.Id,
            written.Version,
            written.TopicId == seenIn ? null : written.TopicId,
            written.Content.ToWritten(),
            line.Text == written.Content.ToWrittenText() ? null : line.Text,
            line.Change,
            IsReady: !written.IsHeld,
            IsOut: written.TakenOutAt is null ? null : true,
            check.InWords(),
            check?.Note?.Value,
            sound.InWords(),
            sound?.Note?.Value,
            line.Problems.Count == 0 ? null : [.. line.Problems.Select(problem => problem.Message)]);
    }
}

internal sealed record ReleaseDetails(
    int? Live, bool IsSame, IReadOnlyList<TopicRelease> Topics, IReadOnlyList<ReleaseProblem> Problems)
{
    public static ReleaseDetails Of(NextRelease next, ReleaseChanges changes)
    {
        var changedIn = changes.Lines.Where(line => line.Line.Change != LineChange.None)
            .ToLookup(line => line.Line.Written.TopicId);
        var goneFrom = changes.Gone.ToLookup(line => line.Written.TopicId);
        var newTexts = changes.Topics.ToDictionary(topic => topic.Id);
        // An import can also remove a whole topic that learners have.
        var topics = next.Draft.Topics.Select(topic => (topic.Id, topic.Description.Name))
            .Concat(next.LiveRelease?.Course.Levels.SelectMany(level => level.Topics).Select(topic => (topic.Id, topic.Name)) ?? [])
            .DistinctBy(topic => topic.Id);
        return new ReleaseDetails(
            next.Live?.Number,
            next.IsSame,
            [
                .. from topic in topics
                   let lines = changedIn[topic.Id].ToLookup(line => line.Waits, line => line.Line.Change)
                   let gone = goneFrom[topic.Id].Count()
                   let texts = newTexts.GetValueOrDefault(topic.Id)
                   where lines.Count > 0 || gone > 0 || texts is not null
                   select new TopicRelease(
                       topic.Id,
                       topic.Name,
                       // Before the first release, nothing is compared, and no topic can wait for a later one.
                       texts?.State ?? (next.LiveRelease is null ? TopicState.Ready : TopicState.Live),
                       lines[false].Count(change => change == LineChange.New),
                       lines[false].Count(change => change == LineChange.Changed),
                       lines[false].Count(change => change == LineChange.TakenOut) + gone,
                       lines[true].Count(),
                       texts is { Changes.Count: > 0 } ? true : null),
            ],
            [.. next.Check.Problems.Select(problem => new ReleaseProblem(problem.Id, problem.Message))]);
    }
}

internal sealed record TopicRelease(
    string Id, string Name, TopicState State, int New, int Changed, int TakenOut, int Waiting, bool? HasNewTexts);

/// <param name="New">How many lines there would be more.</param>
/// <param name="AlreadyThere">Their places in the list, from 1.</param>
internal sealed record TriedLines(int New, IReadOnlyList<int> AlreadyThere, IReadOnlyList<ProblemInList> Problems)
{
    public static TriedLines Of(IReadOnlyList<PlacedLine> lines, IReadOnlyList<PlacedTry> tried, ICourseGrammar grammar) => new(
        tried.Count(line => line.IsNew),
        [.. tried.Index().Where(line => !line.Item.IsNew).Select(line => line.Index + 1)],
        [
            .. from line in tried.Index()
               from problem in line.Item.Problems
               let response = problem.ToResponse(grammar)
               select new ProblemInList(
                   line.Index + 1,
                   lines[line.Index].Content.ToWrittenText(),
                   response.Message,
                   response.Suggestions.Count == 0 ? null : response.Suggestions),
        ]);
}

internal sealed record ProblemInList(int Line, string Text, string Problem, IReadOnlyList<string>? Suggestions);
