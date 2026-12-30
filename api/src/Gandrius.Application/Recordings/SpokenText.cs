using System.Text;
using System.Text.RegularExpressions;

namespace Gandrius.Application.Recordings;

public static partial class SpokenText
{
    /// <summary>
    /// What two texts have in common when they sound the same: "kat[ė]", "Katė." and "katė" are all "katė". The website
    /// looks recordings up with the same rules, in engine/text.ts.
    /// </summary>
    public static string KeyOf(string text)
    {
        var letters = text.Replace("[", "", StringComparison.Ordinal).Replace("]", "", StringComparison.Ordinal)
            .Normalize(NormalizationForm.FormC)
            .ToLowerInvariant();
        return Spaces().Replace(NotSpoken().Replace(letters, " "), " ").Trim();
    }

    [GeneratedRegex(@"[^\p{L}\p{N}\s]")]
    private static partial Regex NotSpoken();

    [GeneratedRegex(@"\s+")]
    private static partial Regex Spaces();
}
