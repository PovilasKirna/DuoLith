using System.Security.Cryptography;
using System.Text;

namespace Gandrius.Application.Checks;

public static class CheckedText
{
    /// <summary>
    /// Another one as soon as either side of the line is written differently. With the length in it, a word that moves from
    /// one side to the other counts too.
    /// </summary>
    public static string HashOf(string lithuanian, string translation) =>
        Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes($"{lithuanian.Length}\n{lithuanian}\n{translation}")));
}
