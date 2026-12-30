using Gandrius.Application.Recordings;

namespace Gandrius.Application.Tests.Recordings;

public sealed class RecordingFileTests
{
    [Fact]
    public void TheSameSoundHasTheSameHash()
    {
        Assert.Equal(
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", new RecordingFile("abc"u8.ToArray()).Hash);
        Assert.NotEqual(new RecordingFile("abc"u8.ToArray()).Hash, new RecordingFile("abd"u8.ToArray()).Hash);
    }

    [Fact]
    public void ChangingTheBytesAfterwardsDoesNotChangeTheFile()
    {
        var bytes = "abc"u8.ToArray();
        var file = new RecordingFile(bytes);

        bytes[0] = 0;

        Assert.Equal("abc"u8.ToArray(), file.Content.ToArray());
    }

    [Fact]
    public void AFileWithoutSoundIsRefused() =>
        Assert.Throws<ArgumentException>(() => new RecordingFile(ReadOnlyMemory<byte>.Empty));
}
