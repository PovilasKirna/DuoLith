using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using Microsoft.EntityFrameworkCore;

namespace Gandrius.Infrastructure.Database;

/// <summary>
/// The keys that protect the cookies are in the database, encrypted with a certificate that isn't. So a copy of the
/// database isn't enough to make the cookie of someone else.
/// </summary>
public sealed class CookieKeys
{
    private readonly GandriusDbContext _database;

    internal CookieKeys(GandriusDbContext database) => _database = database;

    /// <summary>
    /// Removes the keys from before there was a certificate, and with them every cookie they protect. Guests are found
    /// again by their key.
    /// </summary>
    /// <returns>How many.</returns>
    public Task<int> RemoveUnencryptedAsync(CancellationToken cancellationToken) =>
        _database.DataProtectionKeys
            .Where(key => key.Xml == null || !key.Xml.Contains("<encryptedSecret "))
            .ExecuteDeleteAsync(cancellationToken);

    /// <param name="text">A certificate with its private key as PKCS #12 without a password, in base64.</param>
    internal static X509Certificate2 ReadCertificate(string text)
    {
        try
        {
            return X509CertificateLoader.LoadPkcs12(Convert.FromBase64String(text), password: null);
        }
        catch (Exception problem) when (problem is FormatException or CryptographicException)
        {
            // Without the text, which is a secret.
            throw new InvalidOperationException("The certificate for the cookie keys can't be read.", problem);
        }
    }
}
