using Gandrius.Infrastructure.Recordings;

namespace Gandrius.Infrastructure.Tests.Recordings;

public sealed class SoundReaderTests
{
    private static readonly byte[] Kava = File.ReadAllBytes("Recordings/kava.mp3");

    private readonly SoundReader _reader = new();

    [Fact]
    public void ARecordingHasALength() => Assert.InRange(_reader.FindLength(Kava)!.Value.TotalSeconds, 1, 3);

    [Fact]
    public void AnythingElseHasNone()
    {
        Assert.Null(_reader.FindLength(default));
        Assert.Null(_reader.FindLength("<html>"u8.ToArray()));
        Assert.Null(_reader.FindLength((byte[])[.. Kava, .. "<html>"u8]));
        Assert.Null(_reader.FindLength(Kava.AsMemory(..^1)));
    }
}
