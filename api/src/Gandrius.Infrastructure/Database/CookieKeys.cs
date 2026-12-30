using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Xml.Linq;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.DataProtection.KeyManagement;
using Microsoft.AspNetCore.DataProtection.Repositories;
using Microsoft.Extensions.DependencyInjection;

namespace Gandrius.Infrastructure.Database;

/// <summary>
/// The keys that protect the cookies are in the database, encrypted with a certificate that isn't. So a copy of the
/// database isn't enough to make the cookie of someone else.
/// </summary>
internal static class CookieKeys
{
    /// <summary>
    /// Keys that aren't encrypted don't count any more, and neither do the cookies they protect. Guests are found again by
    /// their key. The keys stay in the database for the containers of the deployment before.
    /// </summary>
    /// <param name="certificate">With its private RSA key as PKCS #12 without a password, in base64.</param>
    public static void EncryptWith(this IDataProtectionBuilder keys, string certificate)
    {
        keys.ProtectKeysWithCertificate(ReadCertificate(certificate));
        keys.Services.PostConfigure<KeyManagementOptions>(options => options.XmlRepository = new EncryptedKeys(
            options.XmlRepository ?? throw new InvalidOperationException("The cookie keys aren't in the database.")));
    }

    private static X509Certificate2 ReadCertificate(string text)
    {
        X509Certificate2 certificate;
        try
        {
            certificate = X509CertificateLoader.LoadPkcs12(Convert.FromBase64String(text), password: null);
        }
        catch (Exception problem) when (problem is FormatException or CryptographicException)
        {
            // Without the text, which is a secret.
            throw new InvalidOperationException("The certificate for the cookie keys can't be read.", problem);
        }

        // Otherwise keys could be encrypted, but never read again.
        using var key = certificate.GetRSAPrivateKey();
        return key is null
            ? throw new InvalidOperationException("The certificate for the cookie keys has no private RSA key.")
            : certificate;
    }

    private sealed class EncryptedKeys(IXmlRepository all) : IXmlRepository
    {
        public IReadOnlyCollection<XElement> GetAllElements() =>
            [.. all.GetAllElements().Where(element => element.Name != "key" || IsEncrypted(element))];

        public void StoreElement(XElement element, string friendlyName) => all.StoreElement(element, friendlyName);

        private static bool IsEncrypted(XElement key) =>
            key.Descendants().Any(part => part.Name.LocalName == "EncryptedData");
    }
}
