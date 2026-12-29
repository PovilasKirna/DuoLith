using System.Text;

namespace Gandrius.Domain.Grammar;

/// <summary>Spelling changes where a stem meets its ending.</summary>
internal static class Spelling
{
    /// <summary>
    /// Softens the last consonant, as before an ending that starts with a back vowel. The letter i marks the
    /// softness, and t and d change too: brolis, brolio; katė, kačių; medis, medžio. After j nothing is written,
    /// because j is already soft.
    /// </summary>
    public static string Soften(string stem) => stem switch
    {
        [.., 'j'] => stem,
        [.. var start, 't'] => start + "či",
        [.. var start, 'd'] => start + "dži",
        _ => stem + "i",
    };

    /// <summary>Undoes the change to t and d in a soft stem that has lost its i: sveč(ias) gives svet(yje).</summary>
    public static string Harden(string stem) => stem switch
    {
        [.. var start, 'č'] => start + "t",
        [.. var start, 'd', 'ž'] => start + "d",
        _ => stem,
    };

    /// <summary>
    /// Writes each letter as one character. Without this, a š typed as s with a separate caron would match no rule.
    /// </summary>
    public static string Compose(string text) => text.Normalize(NormalizationForm.FormC);

    public static string Capitalise(string word) => word is [var first, .. var rest] ? char.ToUpperInvariant(first) + rest : word;
}
