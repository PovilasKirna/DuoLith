namespace Gandrius.Api.Accounts;

internal static class CookieKeySettings
{
    /// <summary>tools/make-key-certificate.sh makes one.</summary>
    public const string Certificate = "Authentication:KeyCertificate";

    /// <summary>
    /// Online, nobody can sign in without the certificate, so that there's never an account whose cookies a copy of the
    /// database can make.
    /// </summary>
    public static bool AreKeysProtected(IConfiguration configuration, IHostEnvironment environment) =>
        environment.IsDevelopment() || !string.IsNullOrEmpty(configuration[Certificate]);
}
