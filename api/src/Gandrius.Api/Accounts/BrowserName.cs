namespace Gandrius.Api.Accounts;

/// <summary>
/// Which browser a request came from, for emails about the account. Anyone can send any text as the name of their browser,
/// so nothing of it ends up in the email: these are all the words there are.
/// </summary>
internal static class BrowserName
{
    // The order matters. Most browsers also name the ones that they want to be taken for.
    private static readonly (string Part, string Name)[] Browsers =
    [
        ("SamsungBrowser/", "Samsung Internet"),
        ("Edg/", "Edge"), ("EdgA/", "Edge"), ("EdgiOS/", "Edge"),
        ("OPR/", "Opera"), ("OPT/", "Opera"),
        ("Firefox/", "Firefox"), ("FxiOS/", "Firefox"),
        ("Chrome/", "Chrome"), ("CriOS/", "Chrome"),
        ("Safari/", "Safari"),
    ];

    private static readonly (string Part, string Name)[] Devices =
    [
        ("iPhone", "an iPhone"),
        ("iPad", "an iPad"),
        ("Android", "Android"),
        ("CrOS", "a Chromebook"),
        ("Windows", "Windows"),
        ("Macintosh", "a Mac"),
        ("Linux", "Linux"),
    ];

    /// <summary>Such as "Safari on an iPhone".</summary>
    public static string Read(HttpRequest request)
    {
        var text = request.Headers.UserAgent.ToString();
        var browser = Find(Browsers, text) ?? "A browser";
        return Find(Devices, text) switch
        {
            // An iPad says that it's a Mac.
            "a Mac" => $"{browser} on a Mac or an iPad",
            { } device => $"{browser} on {device}",
            null => browser == "A browser" ? "A browser we don’t know" : browser,
        };
    }

    private static string? Find((string Part, string Name)[] names, string text) =>
        names.FirstOrDefault(each => text.Contains(each.Part, StringComparison.Ordinal)).Name;
}
