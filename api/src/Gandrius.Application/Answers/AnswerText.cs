using System.Text;
using System.Text.RegularExpressions;

namespace Gandrius.Application.Answers;

public static partial class AnswerText
{
    /// <summary>
    /// What is left of an answer when it's compared: "Labai skanu!" and "labai,  skanu" are both "labai skanu". The website
    /// marks answers with the same rules, in engine/text.ts.
    /// </summary>
    public static string KeyOf(string given) =>
        Spaces().Replace(Marks().Replace(given.Normalize(NormalizationForm.FormC).ToLowerInvariant(), " "), " ").Trim();

    [GeneratedRegex(@"[^\p{L}\p{N}\s]")]
    private static partial Regex Marks();

    [GeneratedRegex(@"\s+")]
    private static partial Regex Spaces();
}
