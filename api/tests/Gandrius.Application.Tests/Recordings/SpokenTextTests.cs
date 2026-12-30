using Gandrius.Application.Recordings;

namespace Gandrius.Application.Tests.Recordings;

public sealed class SpokenTextTests
{
    [Theory]
    [InlineData("Katė.", "katė")]
    [InlineData("kat[ė]", "katė")]
    [InlineData("  Labas,   kaip sekasi? ", "labas kaip sekasi")]
    [InlineData("ŽĄSIS – 2!", "žąsis 2")]
    [InlineData("s\u030Cuo", "šuo")] // The caron as a character of its own
    [InlineData("...", "")]
    public void TextsThatSoundTheSameShareAKey(string text, string key) => Assert.Equal(key, SpokenText.KeyOf(text));
}
