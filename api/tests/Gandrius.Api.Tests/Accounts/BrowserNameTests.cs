using Gandrius.Api.Accounts;
using Microsoft.AspNetCore.Http;

namespace Gandrius.Api.Tests.Accounts;

public sealed class BrowserNameTests
{
    private const string WebKit = "AppleWebKit/605.1.15 (KHTML, like Gecko)";
    private const string Blink = "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0";

    [Theory]
    [InlineData($"Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) {WebKit} Version/18.5 Mobile/15E148 Safari/604.1", "Safari on an iPhone")]
    [InlineData($"Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) {WebKit} CriOS/140.0 Mobile/15E148 Safari/604.1", "Chrome on an iPhone")]
    [InlineData($"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) {WebKit} Version/18.5 Safari/605.1.15", "Safari on a Mac or an iPad")]
    [InlineData($"Mozilla/5.0 (Windows NT 10.0; Win64; x64) {Blink} Safari/537.36 Edg/140.0.0.0", "Edge on Windows")]
    [InlineData($"Mozilla/5.0 (Linux; Android 10; K) {Blink} Mobile Safari/537.36", "Chrome on Android")]
    [InlineData($"Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36", "Samsung Internet on Android")]
    [InlineData("Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0", "Firefox on Linux")]
    [InlineData("Something (Windows)", "A browser on Windows")]
    [InlineData("Call +1 555 0100 to get your account back", "A browser we don’t know")]
    [InlineData("", "A browser we don’t know")]
    public void ItSaysWhichBrowserOnWhichDevice(string sent, string expected)
    {
        var request = new DefaultHttpContext().Request;
        request.Headers.UserAgent = sent;

        Assert.Equal(expected, BrowserName.Read(request));
    }
}
