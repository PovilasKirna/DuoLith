using System.Security.Cryptography;
using System.Text;

namespace Gandrius.Application.Checks;

public static class CheckedText
{
    /// <summary>
    /// Another one as soon as either side of the line is written differently. With the length in it, a word that moves from
    /// one side to the other counts too.
    /// </summary>
    /// <param name="edition">
    /// Of the line. Nobody can check a new one before they've seen it, whatever the clock of their phone says. The first
    /// isn't in the hash, because there were checks before there were editions. The others stand at the front, where no text
    /// can look like them.
    /// </param>
    public static string HashOf(string lithuanian, string translation, int edition = 0) =>
        Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(
            $"{(edition == 0 ? "" : $"edition {edition}\n")}{lithuanian.Length}\n{lithuanian}\n{translation}")));
}
