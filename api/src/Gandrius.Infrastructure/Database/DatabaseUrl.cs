using Npgsql;

namespace Gandrius.Infrastructure.Database;

/// <summary>Reads "postgresql://user:password@host/name?sslmode=require", the form that hosted Postgres gives out.</summary>
internal static class DatabaseUrl
{
    /// <summary>Returns the form that Npgsql reads.</summary>
    /// <exception cref="FormatException">It can't be read. The message leaves the address out, since it has a password.</exception>
    public static string ToConnectionString(string url)
    {
        if (!Uri.TryCreate(url, UriKind.Absolute, out var address)
            || address.Scheme is not ("postgres" or "postgresql")
            || address.Host.Length == 0)
        {
            throw new FormatException("The database address is not a postgresql:// URL.");
        }

        var login = address.UserInfo.Split(':', 2);
        var settings = new NpgsqlConnectionStringBuilder
        {
            Host = address.Host,
            Port = address.Port > 0 ? address.Port : NpgsqlConnection.DefaultPort,
            Database = Uri.UnescapeDataString(address.AbsolutePath.TrimStart('/')),
            Username = Uri.UnescapeDataString(login[0]),
            Password = login.Length > 1 ? Uri.UnescapeDataString(login[1]) : null,

            // Long enough for a sleeping database to wake up.
            Timeout = 15,

            // A pooler gives each transaction another session, so there is no session of ours to clean up.
            NoResetOnClose = true,

            // Kerberos, which hosted Postgres doesn't use. Trying it logs an error, as the image doesn't have its library.
            GssEncryptionMode = GssEncryptionMode.Disable,
        };

        // Other settings are for other drivers.
        foreach (var setting in address.Query.TrimStart('?').Split('&'))
        {
            switch (setting.Split('=', 2))
            {
                case ["sslmode", var value]:
                    settings.SslMode = Parse<SslMode>(value, "sslmode");
                    break;
                case ["channel_binding", var value]:
                    settings.ChannelBinding = Parse<ChannelBinding>(value, "channel_binding");
                    break;
            }
        }

        return settings.ConnectionString;
    }

    private static T Parse<T>(string value, string setting)
        where T : struct, Enum =>
        Enum.TryParse<T>(value.Replace("-", ""), ignoreCase: true, out var parsed)
            ? parsed
            : throw new FormatException($"The database address has an unknown {setting}.");
}
