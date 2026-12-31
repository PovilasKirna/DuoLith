using Gandrius.Application.Recordings;
using Gandrius.Domain.Course;

namespace Gandrius.Application.Answers;

public static class PhraseAnswers
{
    /// <summary>Whether learners get it marked as right, whatever its capitals and commas.</summary>
    public static bool HasAnswer(this Phrase phrase, string given) =>
        phrase.Lithuanian.Any(right => SpokenText.KeyOf(right) == SpokenText.KeyOf(given));

    /// <summary>Adds one more right answer. It gets the capital and the full stop of the text, which many leave out.</summary>
    public static Phrase WithAnswer(this Phrase phrase, string given)
    {
        var answer = given.Trim();
        if (char.IsUpper(phrase.Text[0]))
        {
            answer = char.ToUpperInvariant(answer[0]) + answer[1..];
        }

        if (char.IsPunctuation(phrase.Text[^1]) && char.IsLetterOrDigit(answer[^1]))
        {
            answer += phrase.Text[^1];
        }

        return phrase with { Alternatives = [.. phrase.Alternatives, answer] };
    }
}
