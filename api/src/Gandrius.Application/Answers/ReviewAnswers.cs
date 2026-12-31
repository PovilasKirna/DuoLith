using Gandrius.Application.Course;
using Gandrius.Application.Recordings;
using Gandrius.Domain.Course;

namespace Gandrius.Application.Answers;

/// <summary>Finds wrong answers that could be right, and shows them next to the line as it is in the draft.</summary>
public sealed class ReviewAnswers(IWrongAnswers answers, ICourseDraftStore drafts)
{
    /// <summary>
    /// People can type anything, also about themselves. What this many wrote isn't about one of them, and it's no typing
    /// mistake either.
    /// </summary>
    public const int FewestPeople = 3;

    public async Task<AnswerReview> ExecuteAsync(CancellationToken cancellationToken)
    {
        var draft = await drafts.LoadAsync(cancellationToken);
        var topics = draft.Topics.ToDictionary(topic => topic.Id);
        var phrases = draft.Lines.Where(line => line is { Content: Phrase, TakenOutAt: null }).ToDictionary(line => line.Id);
        var decisions = await answers.ListDecisionsAsync(cancellationToken);
        var refused = decisions.Where(decision => !decision.IsAccepted)
            .Select(decision => (decision.LineId, SpokenText.KeyOf(decision.Given))).ToHashSet();

        // The draft says whether something is right. Someone can have added an answer, or taken it out, on the page of the line.
        return new AnswerReview(
            [
                .. from answer in await answers.ListAsync(FewestPeople, cancellationToken)
                   where phrases.ContainsKey(answer.LineId)
                       && !IsRight(answer.LineId, answer.Given)
                       && !refused.Contains((answer.LineId, SpokenText.KeyOf(answer.Given)))
                   select new AnswerToDecide(answer, PhraseOf(answer.LineId), TopicOf(answer.LineId)),
            ],
            [
                .. from decision in decisions
                   where phrases.ContainsKey(decision.LineId)
                       && decision.IsAccepted == IsRight(decision.LineId, decision.Given)
                   select new DecidedAnswer(decision, PhraseOf(decision.LineId), TopicOf(decision.LineId)),
            ]);

        Phrase PhraseOf(string lineId) => (Phrase)phrases[lineId].Content;

        Topic TopicOf(string lineId) => topics[phrases[lineId].TopicId];

        bool IsRight(string lineId, string given) => PhraseOf(lineId).HasAnswer(given);
    }
}

public sealed record AnswerReview(IReadOnlyList<AnswerToDecide> ToDecide, IReadOnlyList<DecidedAnswer> Decided);

public sealed record AnswerToDecide(WrongAnswer Answer, Phrase Phrase, Topic Topic);

public sealed record DecidedAnswer(AnswerDecision Decision, Phrase Phrase, Topic Topic);
