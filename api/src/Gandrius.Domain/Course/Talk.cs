using System.Text.Json;

namespace Gandrius.Domain.Course;

/// <summary>A short talk between two people, and questions about it. Learners hear it and answer one of them each time.</summary>
/// <param name="Translation">What it's called, such as "At the café".</param>
/// <param name="Turns">What they say, in order.</param>
public sealed record Talk(
    string Translation,
    IReadOnlyList<TalkPerson> People,
    IReadOnlyList<TalkTurn> Turns,
    IReadOnlyList<TalkQuestion> Questions) : LineContent(Translation)
{
    private const int PeopleCount = 2;
    private const int WrongCount = 2;
    private const string The = "The ";

    /// <summary>The wrong replies too, because learners read them.</summary>
    public override IEnumerable<string> Lithuanian =>
        [.. Turns.Select(turn => turn.Text), .. Questions.OfType<ReplyQuestion>().SelectMany(question => question.Wrong)];

    /// <summary>All of its lines, one after the other.</summary>
    public override string ToWrittenText() => string.Join(' ', Turns.Select(turn => turn.Text));

    /// <summary>
    /// One mark counts for all of it. As JSON, because it has to say where each text ends: a sentence that moves to the next
    /// line, or from a wrong answer to the right one, needs a new check. Whose voice it is, can only be heard.
    /// </summary>
    public override string ToCheckedTranslation()
    {
        string[][] parts =
        [
            [Translation],
            .. Turns.Select(turn => new[] { turn.Who, turn.Text, turn.Translation }),
            .. Questions.Select(question => question switch
            {
                ReplyQuestion reply => (string[])["reply", $"{reply.ReplyTo}", .. reply.Wrong],
                MeaningQuestion meaning => ["meaning", meaning.Question, meaning.Answer, .. meaning.Wrong],
                _ => throw new InvalidOperationException($"Nobody can check a {question.GetType().Name}"),
            }),
        ];
        return JsonSerializer.Serialize(parts);
    }

    /// <summary>What learners read over the talk. Only for a talk without problems, like the answer.</summary>
    public string TextOf(TalkQuestion question) => question switch
    {
        ReplyQuestion reply => $"What does {InsideASentence(Turns[reply.ReplyTo].Who)} say?",
        MeaningQuestion meaning => meaning.Question,
        _ => throw new ArgumentException($"No text for a {question.GetType().Name}", nameof(question)),
    };

    /// <summary>The right one.</summary>
    public string AnswerTo(TalkQuestion question) => question switch
    {
        ReplyQuestion reply => Turns[reply.ReplyTo].Text,
        MeaningQuestion meaning => meaning.Answer,
        _ => throw new ArgumentException($"No answer to a {question.GetType().Name}", nameof(question)),
    };

    public IEnumerable<string> FindProblems() => [.. FindProblemsWithPeople(), .. FindProblemsWithQuestions()];

    private IEnumerable<string> FindProblemsWithPeople()
    {
        if (Turns.Count is < 2 or > 4)
        {
            yield return $"has {Turns.Count} lines, and a talk needs two to four";
        }

        var names = People.Select(person => person.Name).Distinct().ToList();
        if (People.Count != PeopleCount || names.Count != PeopleCount)
        {
            yield return "needs exactly two people with different names";
        }

        var speakers = Turns.Select(turn => turn.Who).Distinct().ToList();
        foreach (var name in speakers.Except(names))
        {
            yield return $"has a line of {name}, who isn't one of its people";
        }

        foreach (var name in names.Except(speakers))
        {
            yield return $"has no line of {name}";
        }
    }

    private IEnumerable<string> FindProblemsWithQuestions()
    {
        if (Questions.Count is < 2 or > 3)
        {
            yield return $"has {Questions.Count} questions, and a talk needs two or three";
        }

        if (!Questions.OfType<ReplyQuestion>().Any())
        {
            yield return "needs a question that asks for the reply";
        }

        foreach (var (index, question) in Questions.Index())
        {
            if (question.Wrong.Count != WrongCount)
            {
                yield return $"question {index + 1} needs exactly two wrong answers";
            }

            if (question is ReplyQuestion reply && !HasReplyTo(reply))
            {
                yield return $"question {index + 1} asks for the reply to line {reply.ReplyTo}, but the other person says nothing after it";
            }
        }

        // The history only has the answer that someone gave, so that has to say which question it was.
        var answers = Questions.SelectMany(question =>
            question is ReplyQuestion reply && !HasReplyTo(reply) ? question.Wrong : question.Wrong.Prepend(AnswerTo(question)));
        foreach (var answer in answers.CountBy(answer => answer, StringComparer.OrdinalIgnoreCase).Where(count => count.Value > 1))
        {
            yield return $"has the answer \"{answer.Key}\" more than once";
        }
    }

    private bool HasReplyTo(ReplyQuestion question) =>
        question.ReplyTo >= 1 && question.ReplyTo < Turns.Count && Turns[question.ReplyTo].Who != Turns[question.ReplyTo - 1].Who;

    /// <summary>"The waiter" starts with a small letter there, and a name such as Ona doesn't.</summary>
    private static string InsideASentence(string name) =>
        name.StartsWith(The, StringComparison.Ordinal) ? $"the {name[The.Length..]}" : name;
}

/// <param name="Name">In English, because nobody has to know the word for a waiter: "The waiter".</param>
/// <param name="Voice">Who reads it aloud, such as "rima".</param>
public sealed record TalkPerson(string Name, string Voice);

/// <param name="Who">The name of one of the people.</param>
public sealed record TalkTurn(string Who, string Text, string Translation);

public abstract record TalkQuestion(IReadOnlyList<string> Wrong);

/// <summary>Asks in English whether someone has understood the talk.</summary>
public sealed record MeaningQuestion(string Question, string Answer, IReadOnlyList<string> Wrong) : TalkQuestion(Wrong);

/// <summary>Leaves out a line of the talk and asks what belongs there.</summary>
/// <param name="ReplyTo">The line before the one that's missing, from 1. So the right answer isn't written twice.</param>
public sealed record ReplyQuestion(int ReplyTo, IReadOnlyList<string> Wrong) : TalkQuestion(Wrong);
