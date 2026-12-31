using System.Text.RegularExpressions;

namespace Gandrius.Domain.Course;

/// <param name="Name">The form it is, such as "genitive". Letters have none.</param>
public sealed record DrillOption(string Text, string? Name);

/// <summary>A drill with everything filled in. The answer stands in square brackets: "Kava be cukr[aus]."</summary>
public sealed partial record WrittenDrill(
    string Text,
    string Translation,
    IReadOnlyList<DrillOption> Options,
    string Tip) : LineContent(Translation)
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
    }

    [GeneratedRegex(@"^[^\[\]]*\[(?<answer>[^\[\]]+)\][^\[\]]*$")]
    private static partial Regex Gap();
}

/// <summary>
/// A drill that names a word and a form, "Kava be {cukrus:gen}.", and leaves the endings to the grammar rules.
/// </summary>
/// <param name="Rule">Why the form is needed, such as the preposition "be".</param>
/// <param name="Avoid">Cases that can't be wrong options, because they would also be right here.</param>
public sealed record FramedDrill(
    string Frame,
    string Translation,
    string Rule,
    IReadOnlyList<string> Avoid) : LineContent(Translation)
{
    // There is nothing to read until the grammar rules have filled the gap.
    public override IEnumerable<string> Lithuanian => [];

    public override string ToWrittenText() => Frame;
}
