using Gandrius.Application.Answers;

namespace Gandrius.Application.Recordings;

public static class SpokenText
{
    /// <summary>
    /// What two texts have in common when they sound the same: "kat[ė]", "Katė." and "katė" are all "katė". The website
    /// looks recordings up with the same rules, in engine/text.ts.
    /// </summary>
    public static string KeyOf(string text) => AnswerText.KeyOf(
        text.Replace("[", "", StringComparison.Ordinal).Replace("]", "", StringComparison.Ordinal));
}
