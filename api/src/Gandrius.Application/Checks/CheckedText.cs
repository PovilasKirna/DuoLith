using System.Security.Cryptography;
using System.Text;

namespace Gandrius.Application.Checks;

public static class CheckedText
{
    /// <summary>Another one as soon as either side of the line is written differently.</summary>
    public static string HashOf(string lithuanian, string translation) =>
        Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes($"{lithuanian}\n{translation}")));
}
