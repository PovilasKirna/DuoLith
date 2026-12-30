using System.Text;
using Gandrius.Domain.Course;

namespace Gandrius.Application.Progress;

/// <summary>How a line was asked and what the learner answered. It doesn't change progress. It shows what people try.</summary>
/// <param name="Exercise">
/// The kind of exercise, such as "typing". Any name will do, so that an answer is never refused because of a new kind.
/// </param>
/// <param name="Given">Their words, the ending or letter they picked, or the id of the word they picked. Null for pairs.</param>
public sealed record Attempt(string Exercise, string? Given)
{
    public const int MaxLength = 200;

    internal string? FindProblem()
    {
        if (!CourseId.IsValid(Exercise))
        {
            return "a kind of exercise that isn't a name";
        }

        // Postgres can't keep a zero byte or half a character.
        return Given is { } given && (given.Length > MaxLength || given.EnumerateRunes().Any(IsBroken))
            ? $"an answer that is longer than {MaxLength} letters, or has characters that aren't text"
            : null;
    }

    private static bool IsBroken(Rune letter) => Rune.IsControl(letter) || letter == Rune.ReplacementChar;
}
