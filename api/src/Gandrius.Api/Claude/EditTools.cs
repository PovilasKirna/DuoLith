using System.ComponentModel;
using Gandrius.Api.Admin;
using Gandrius.Application.Admin;
using Gandrius.Application.Course;
using Gandrius.Domain.Course;
using ModelContextProtocol;
using ModelContextProtocol.Server;

namespace Gandrius.Api.Claude;

/// <summary>
/// What Claude can change, in the name of whoever made the key. Nothing here reaches a learner, and nothing says that a line
/// is right: Claude may have written it.
/// </summary>
internal sealed class EditTools(
    IHttpContextAccessor http,
    CourseEditing editing,
    CompareDraft compare,
    ITopicEditor topics,
    ICourseEditor editor,
    MarkReady markReady,
    ReadChecks checks,
    ICourseGrammar grammar,
    TimeProvider clock)
{
    private const string NotPlaced =
        "Nothing was done. There's no such level, or no topic \"after\" in it.";

    private Author Author => http.HttpContext!.ReadAuthor();

    [McpServerTool(Name = "add_topic", Title = "Make a topic", ReadOnly = false, Destructive = false, Idempotent = true, OpenWorld = false)]
    [Description(
        "Makes an empty topic. Learners get it with a release, once every lesson has lines and all of them are ready. The answer has its id, which never changes. "
        + "When the level has one with the same name, English and grammar already, that one comes back.")]
    public async Task<SavedTopic> AddTopicAsync(
        [Description(TopicFormat)] WrittenTopic topic, CancellationToken cancellationToken)
    {
        await RefuseWhenOffAsync(cancellationToken);
        if (!topic.IsFilledIn || !topic.HasFewLessons)
        {
            throw new McpException($"Nothing was done. {WrittenTopic.Limits}");
        }

        return await topics.AddAsync(topic.ToPlan(), Author, clock.GetUtcNow(), cancellationToken) is { } id
            ? new SavedTopic(id)
            : throw new McpException(NotPlaced);
    }

    [McpServerTool(Name = "change_topic", Title = "Change a topic", ReadOnly = false, Destructive = true, Idempotent = true, OpenWorld = false)]
    [Description(
        "Changes the texts, the place or the number of lessons of a topic that learners have never had. "
        + "Nothing is done when someone has changed it since get_topic.")]
    public async Task<SavedTopic> ChangeTopicAsync(
        [Description("From get_course.")] string id,
        [Description("The topic as get_topic showed it, with the number of its lessons.")] WrittenTopic seen,
        [Description("All of it as it should be. " + TopicFormat)] WrittenTopic topic,
        CancellationToken cancellationToken)
    {
        await RefuseWhenOffAsync(cancellationToken);
        if (!topic.IsFilledIn || !topic.HasFewLessons)
        {
            throw new McpException($"Nothing was done. {WrittenTopic.Limits}");
        }

        return await topics.ChangeAsync(id, seen.ToPlan(), topic.ToPlan(), Author, clock.GetUtcNow(), cancellationToken) switch
        {
            TopicEditResult.Done => new SavedTopic(id),
            TopicEditResult.NotFound => throw CourseTools.NoTopic(id),
            TopicEditResult.OnlyByAPerson => throw new McpException(
                "Nothing was done. Learners have this topic or have had it, so only a person can change it, in the panel."),
            TopicEditResult.ChangedSince => throw new McpException(
                "Nothing was done. Someone has changed the topic since, or \"seen\" isn't how it was. get_topic shows how it is now."),
            _ => throw new McpException($"{NotPlaced} Or a lesson that would go has lines."),
        };
    }

    [McpServerTool(Name = "add_lines", Title = "Add lines", ReadOnly = false, Destructive = false, Idempotent = true, OpenWorld = false)]
    [Description(
        "Puts lines at the end of the lessons of a topic, all of them or none, in the order of the list. They wait until a person has checked them. "
        + "A line that its lesson has already isn't added again, so the same list can be sent twice. "
        + "The answer is like that of try_lines. Lines with a problem are added too, and can't be released before it's gone. " + SentLines.Format)]
    public async Task<AddedLines> AddLinesAsync(
        [Description("From get_course.")] string topicId,
        [Description(SentLines.Limits)] IReadOnlyList<LineInList> lines,
        CancellationToken cancellationToken)
    {
        await RefuseWhenOffAsync(cancellationToken);
        var placed = SentLines.Read(lines);
        if (await editor.AddManyAsync(topicId, placed, Author, clock.GetUtcNow(), cancellationToken) is not { } ids)
        {
            throw CourseTools.NoPlace(topicId);
        }

        // Not tried beforehand, because the draft can have changed between that and saving them.
        var found = (await compare.ExecuteAsync(cancellationToken)).Problems.ToLookup(problem => problem.Id);
        var (added, alreadyThere, problems) = TriedLines.Of(
            placed, [.. ids.Select(id => id is null ? new PlacedTry(false, []) : new PlacedTry(true, [.. found[id]]))], grammar);
        return new AddedLines(added, alreadyThere, problems);
    }

    [McpServerTool(Name = "change_line", Title = "Correct a line", ReadOnly = false, Destructive = true, Idempotent = true, OpenWorld = false)]
    [Description(
        "Writes a line again, all of it. It waits then, and a person has to check it, also when it was checked before. Learners keep what they have until a release. "
        + "The answer has the line as it is now. When \"isDone\" is false, someone has changed it since get_topic, and nothing was done. " + SentLines.Format)]
    public async Task<ChangedLine> ChangeLineAsync(
        [Description("From get_topic.")] string id,
        [Description("From get_topic.")] uint version,
        WrittenLine line,
        CancellationToken cancellationToken)
    {
        await RefuseWhenOffAsync(cancellationToken);
        if (!line.TryRead(out var content))
        {
            throw new McpException($"Nothing was done. {WrittenLine.Limits}");
        }

        var edit = new LineEdit(id, version, Author, clock.GetUtcNow());
        return await AnswerAsync(await editor.RewriteAsync(edit, content, isHeld: true, cancellationToken), id, cancellationToken);
    }

    [McpServerTool(Name = "take_out_line", Title = "Take out a line", ReadOnly = false, Destructive = true, Idempotent = true, OpenWorld = false)]
    [Description(
        "Takes out a line that learners have never had. A person can bring it back in the panel. "
        + "When \"isDone\" is false, someone has changed it since get_topic, and nothing was done.")]
    public async Task<ChangedLine> TakeOutLineAsync(
        [Description("From get_topic.")] string id,
        [Description("From get_topic.")] uint version,
        CancellationToken cancellationToken)
    {
        await RefuseWhenOffAsync(cancellationToken);
        var edit = new LineEdit(id, version, Author, clock.GetUtcNow());
        return await AnswerAsync(await editor.TakeOutAsync(edit, isOut: true, cancellationToken), id, cancellationToken);
    }

    [McpServerTool(Name = "mark_ready", Title = "Mark checked lines as ready", ReadOnly = false, Destructive = false, Idempotent = true, OpenWorld = false)]
    [Description(
        "Says that lines of a topic can go into the next release. It only works for lines without problems whose \"check\" is right, which only a person can say. "
        + "The answer has how many of them are ready now, and the ids of those that still wait.")]
    public async Task<MarkedLines> MarkReadyAsync(
        [Description("From get_course.")] string topicId,
        [Description("At least one, and at most 500, with the version from get_topic.")] IReadOnlyList<LineVersion> lines,
        CancellationToken cancellationToken)
    {
        await RefuseWhenOffAsync(cancellationToken);
        // The reader lets a null through inside a list.
        if (lines.Count is 0 or > ReadyRequest.MostLines || lines.Any(line => line is null))
        {
            throw new McpException($"Nothing was done. At least one line, and at most {ReadyRequest.MostLines}.");
        }

        var (by, at) = (Author, clock.GetUtcNow());
        if (await markReady.ExecuteAsync(
            topicId, [.. lines.Select(line => new LineEdit(line.Id, line.Version, by, at))], cancellationToken) is null)
        {
            throw CourseTools.NoTopic(topicId);
        }

        // Not how many changed: the same request can come twice.
        var ready = (await compare.ExecuteAsync(cancellationToken)).Lines
            .Where(line => line.Written.TopicId == topicId && !line.Written.IsHeld)
            .Select(line => line.Written.Id)
            .ToHashSet();
        var byReady = lines.Select(line => line.Id).Distinct().ToLookup(ready.Contains);
        return new MarkedLines(byReady[true].Count(), [.. byReady[false]]);
    }

    private const string TopicFormat =
        "\"name\" is in Lithuanian, \"translation\" is its English, and \"grammar\" says in English what it teaches, or is empty. "
        + "\"after\" is the id of the topic before it in the same level, or null for the first place. \"lessons\" is how many it has, from 1 to 10.";

    private async Task RefuseWhenOffAsync(CancellationToken cancellationToken)
    {
        if (await editing.FindStateAsync(cancellationToken) == EditingState.Off)
        {
            throw new McpException("Nothing was done. The course still comes from git here, so nobody can change it in the panel.");
        }
    }

    private async Task<ChangedLine> AnswerAsync(EditResult result, string id, CancellationToken cancellationToken) => result switch
    {
        EditResult.NotFound => throw NoLine(id),
        EditResult.OnlyByAPerson => throw new McpException(
            "Nothing was done. Learners have this line or have had it, so only a person can take it out, in the panel."),
        _ => await ShowAsync(result == EditResult.Done, await FindLineAsync(id, cancellationToken), cancellationToken),
    };

    private async Task<ChangedLine> ShowAsync(bool isDone, ComparedLine line, CancellationToken cancellationToken) =>
        new(isDone, LineDetails.Of(line, await checks.ExecuteAsync([line], cancellationToken)));

    private async Task<ComparedLine> FindLineAsync(string id, CancellationToken cancellationToken) =>
        (await compare.ExecuteAsync(cancellationToken)).Lines.FirstOrDefault(line => line.Written.Id == id) ?? throw NoLine(id);

    private static McpException NoLine(string id) => new($"Nothing was done. There's no line \"{id}\". get_topic has the ids.");
}

/// <param name="Id">It stays the same, whatever the topic is called later.</param>
internal sealed record SavedTopic(string Id);

/// <param name="Added">How many are new.</param>
/// <param name="AlreadyThere">Their places in the list, from 1.</param>
internal sealed record AddedLines(int Added, IReadOnlyList<int> AlreadyThere, IReadOnlyList<ProblemInList> Problems);

/// <param name="Line">As it is now, whether it was changed or someone else was first.</param>
internal sealed record ChangedLine(bool IsDone, LineDetails Line);

/// <param name="StillWaiting">The ids of the others.</param>
internal sealed record MarkedLines(int Ready, IReadOnlyList<string> StillWaiting);
