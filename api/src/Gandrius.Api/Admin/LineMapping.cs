using System.Diagnostics;
using Gandrius.Api.Course;
using Gandrius.Application.Course;
using Gandrius.Application.Recordings;
using Gandrius.Domain.Course;

namespace Gandrius.Api.Admin;

internal static class LineMapping
{
    public static AdminLines ToAdminLines(this ComparedDraft compared, LineSounds sounds, EditingState editing)
    {
        var problems = compared.Problems.ToLookup(problem => problem.Id, problem => problem.Message);
        return new AdminLines(
            [
                .. compared.Draft.Topics.Select(topic => new AdminTopic(
                    topic.Id,
                    topic.Description.Name,
                    topic.Description.Translation,
                    topic.Description.Grammar,
                    topic.LevelNumber,
                    topic.Lessons,
                    topic.Practice,
                    compared.StateOf(topic.Id),
                    // An empty lesson is no mistake while a new topic is being written. It stays out of the release.
                    compared.StateOf(topic.Id) == TopicState.Waiting ? [] : [.. problems[topic.Id]])),
            ],
            [.. compared.Lines.Select(line => ToLine(line, sounds))],
            editing);
    }

    public static LineResponse ToResponse(this ComparedLine line, CourseDraft draft, ICourseGrammar grammar, IReadOnlyList<LineEvent> events, EditingState editing) => new(
        line.Written.Id,
        line.Written.TopicId,
        line.Written.Version,
        ToWritten(line.Written.Content),
        line.Written.IsHeld,
        line.Written.TakenOutAt is not null,
        ToItem(line.Written.Id, line.Finished),
        ToItem(line.Written.Id, line.Live),
        line.Change,
        [.. line.Problems.Select(problem => problem.ToResponse(grammar))],
        [
            .. draft.Topics.SelectMany(topic =>
                UsesIn(topic, topic.Lessons, isPractice: false).Concat(UsesIn(topic, topic.Practice, isPractice: true)))
                .Where(use => use.LineIds.Contains(line.Written.Id))
                .Select(use => use.Use),
        ],
        [
            .. events.Select(each => new LineEventResponse(
                each.Kind, each.At, each.By, each.IsWithClaude, each.Changes, each.Before is null ? null : ToWritten(each.Before))),
        ],
        editing);

    public static LineProblem ToResponse(this CourseProblem problem, ICourseGrammar grammar) => new(
        problem.Message, problem.UnknownWord, problem.UnknownWord is { } word ? [.. grammar.SimilarTo(word)] : []);

    public static AdminLine ToLine(this ComparedLine line, LineSounds sounds)
    {
        var content = line.Written.Content;
        var key = SpokenText.KeyOf(line.Text);
        return new AdminLine(
            line.Written.Id,
            line.Written.TopicId,
            line.Written.Version,
            content switch
            {
                Domain.Course.Word => AdminLineKind.Word,
                Domain.Course.Phrase => AdminLineKind.Phrase,
                WrittenDrill or FramedDrill => AdminLineKind.Drill,
                Domain.Course.Table or FilledTable => AdminLineKind.Table,
                Domain.Course.Pair or FinishedPair => AdminLineKind.Pair,
                Domain.Course.Number or FinishedNumber => AdminLineKind.Number,
                Domain.Course.Talk => AdminLineKind.Talk,
                _ => throw NotKnown(content),
            },
            line.Text,
            content.Translation,
            line.TextHash,
            sounds.Spoken.GetValueOrDefault(key),
            sounds.NewOnes.GetValueOrDefault(key)?.Count ?? 0,
            sounds.NewOnes.GetValueOrDefault(key)?.Newest,
            line.Change,
            line.Written.IsHeld,
            line.Written.TakenOutAt is not null,
            [.. line.Problems.Select(problem => problem.Message)],
            content is Domain.Course.Talk talk ? new AdminTalk(sounds.OfTurns(talk), QuestionsOf(line.Written.Id, talk)) : null);
    }

    /// <summary>As learners get them. A talk with a problem can have a question without an answer, so then there are none.</summary>
    private static IReadOnlyList<Course.TalkQuestion> QuestionsOf(string id, Domain.Course.Talk talk) =>
        !talk.FindProblems().Any() && ToItem(id, talk) is Course.Talk { Questions: var questions } ? questions : [];

    private static IEnumerable<(LineUse Use, IReadOnlyList<string> LineIds)> UsesIn(
        Domain.Course.Topic topic, IReadOnlyList<IReadOnlyList<string>> lists, bool isPractice) =>
        lists.Select((ids, index) => (new LineUse(topic.Id, index + 1, isPractice), ids));

    private static Item? ToItem(string id, LineContent? content) =>
        content is null ? null : new ReleasedLine(id, content).ToItem();

    public static WrittenLine ToWritten(this LineContent content) => content switch
    {
        Domain.Course.Word word => new WrittenWord(word.Text, word.Translation, word.Syllables),
        Domain.Course.Phrase phrase => new WrittenPhrase(phrase.Text, phrase.Translation, phrase.Alternatives, phrase.Decoys),
        WrittenDrill drill => new HandDrill(
            drill.Text,
            drill.Translation,
            [.. drill.Options.Select(option => new Course.DrillOption(option.Text, option.Name))],
            drill.Tip,
            drill.Syllables),
        FramedDrill drill => new FrameDrill(drill.Frame, drill.Translation, drill.Rule, drill.Avoid, drill.Syllables),
        Domain.Course.Table table => new WrittenTable(table.Text, table.Translation, table.Form),
        Domain.Course.Pair pair => new WrittenPair(pair.Text, pair.Translation, pair.Who, pair.Whom),
        Domain.Course.Number number => new WrittenNumber(number.Text, number.Translation, number.Shows),
        Domain.Course.Talk talk => new WrittenTalk(
            talk.Translation,
            [.. talk.People.Select(person => new Course.TalkPerson(person.Name, person.Voice))],
            [.. talk.Turns.Select(turn => new Course.TalkTurn(turn.Who, turn.Text, turn.Translation))],
            [.. talk.Questions.Select(ToWritten)]),
        _ => throw NotKnown(content),
    };

    private static WrittenQuestion ToWritten(Domain.Course.TalkQuestion question) => question switch
    {
        ReplyQuestion reply => new WrittenQuestion(reply.Wrong, reply.ReplyTo),
        MeaningQuestion meaning => new WrittenQuestion(meaning.Wrong, Question: meaning.Question, Answer: meaning.Answer),
        _ => throw new UnreachableException($"The panel can't show a {question.GetType().Name}"),
    };

    private static UnreachableException NotKnown(LineContent content) => new($"The panel can't show a {content.GetType().Name}");
}
