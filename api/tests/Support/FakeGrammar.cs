using System.Text.RegularExpressions;
using Gandrius.Application.Course;
using Gandrius.Domain.Course;
using DrillForm = Gandrius.Domain.Grammar.Drills.DrillForm;

namespace Gandrius.Tests.Support;

/// <summary>
/// Fills a frame with the word as it stands. It knows every word except the ones it's told not to, and thinks that words with
/// the same three first letters are forms of one word.
/// </summary>
internal sealed partial class FakeGrammar(params string[] unknownWords) : ICourseGrammar
{
    public IReadOnlyList<DrillRule> Rules => [];

    public DrillExpansion Expand(string lineId, FramedDrill drill, CourseLexicon lexicon)
    {
        var gap = Gap().Match(drill.Frame);
        return gap.Success
            ? DrillExpansion.Done(new WrittenDrill(
                Gap().Replace(drill.Frame, "[${word}]"),
                drill.Translation,
                [new DrillOption(gap.Groups["word"].Value, "right"), new DrillOption("x", "wrong")],
                $"Because of {drill.Rule}."), aim: null)
            : DrillExpansion.Refused("bad frame");
    }

    /// <summary>The word with a number for each person: "gerti1".</summary>
    public TableExpansion Fill(Table table, CourseLexicon lexicon) => table.Form == "prs"
        ? TableExpansion.Done(
            new FilledTable(table.Text, table.Translation, DrillForm.Present, [.. Enumerable.Range(1, 5).Select(i => table.Text + i)], [table.Text + "k"]))
        : TableExpansion.Refused("bad form");

    public DrillForm? FormNamed(string name) => null;

    public bool IsWord(string word) => !unknownWords.Contains(word);

    public IEnumerable<string> SimilarTo(string word) => [];

    public IEnumerable<string> EntriesOf(string word) => [word[..Math.Min(3, word.Length)]];

    [GeneratedRegex(@"\{\^?(?<word>[^:}@]+)[^}]*\}")]
    private static partial Regex Gap();

    public IReadOnlyList<WordForms> FormsOf(string text, CourseLexicon lexicon) => [];
}
