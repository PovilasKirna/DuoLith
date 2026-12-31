using System.Text.RegularExpressions;

namespace Gandrius.Domain.Course;

/// <param name="Name">The form it is, such as "genitive". Letters have none.</param>
public sealed record DrillOption(string Text, string? Name);

/// <summary>A drill with everything filled in. The answer stands in square brackets: "Kava be cukr[aus]."</summary>
/// <param name="Syllables">
/// Of the word with the answer, like those of a <see cref="Word"/>. For a form that's written like another one, but said
/// differently: "ka-VOS" is of coffee, and "KA-vos" are coffees.
/// </param>
public sealed partial record WrittenDrill(
    string Text,
    string Translation,
    IReadOnlyList<DrillOption> Options,
    string Tip,
    string? Syllables = null) : LineContent(Translation)
{
    public override IEnumerable<string> Lithuanian => [Text.Replace("[", "").Replace("]", "")];

    /// <summary>The right option, or null when there's a mistake in the drill.</summary>
    public DrillOption? FindAnswer() =>
        Options.FirstOrDefault(option => option.Text == Gap().Match(Text).Groups["answer"].Value);

    public IEnumerable<string> FindProblems()
    {
        var gap = Gap().Match(Text);
        if (!gap.Success)
        {
            yield return "needs exactly one answer in square brackets";
        }
        else if (!Options.Any(option => option.Text == gap.Groups["answer"].Value))
        {
            yield return "answer missing from options";
        }

        if (Options.DistinctBy(option => option.Text).Count() < Options.Count)
        {
            yield return "repeated option";
        }

        var asked = AskedWord().Match(Text).Value.Replace("[", "").Replace("]", "");
        if (Syllables is not null && asked.Any(char.IsWhiteSpace))
        {
            yield return "has syllables, so its gap can't be longer than one word";
            yield break;
        }

        foreach (var problem in Course.Syllables.FindProblems(Syllables, asked))
        {
            yield return problem;
        }
    }

    [GeneratedRegex(@"^[^\[\]]*\[(?<answer>[^\[\]]+)\][^\[\]]*$")]
    private static partial Regex Gap();

    [GeneratedRegex(@"[\p{L}\p{M}]*\[[^\[\]]+\][\p{L}\p{M}]*")]
    private static partial Regex AskedWord();
}

/// <summary>
/// A drill that names a word and a form, "Kava be {cukrus:gen}.", and leaves the endings to the grammar rules.
/// </summary>
/// <param name="Rule">Why the form is needed, such as the preposition "be".</param>
/// <param name="Avoid">Cases that can't be wrong options, because they would also be right here.</param>
/// <param name="Syllables">As in a <see cref="WrittenDrill"/>.</param>
public sealed record FramedDrill(
    string Frame,
    string Translation,
    string Rule,
    IReadOnlyList<string> Avoid,
    string? Syllables = null) : LineContent(Translation)
{
    // There is nothing to read until the grammar rules have filled the gap.
    public override IEnumerable<string> Lithuanian => [];

    public override string ToWrittenText() => Frame;
}
