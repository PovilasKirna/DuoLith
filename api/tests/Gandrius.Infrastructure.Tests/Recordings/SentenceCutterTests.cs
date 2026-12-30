using Gandrius.Application.Recordings;
using Gandrius.Infrastructure.Recordings;

namespace Gandrius.Infrastructure.Tests.Recordings;

/// <summary>With "Čia yra kava. Kava.", put together from two recordings of the course with a pause between them.</summary>
public sealed class SentenceCutterTests
{
    private static readonly byte[] Kava = File.ReadAllBytes("Recordings/kava.mp3");

    private readonly SentenceCutter _cutter = new();

    [Fact]
    public void OnlyTheWordAfterThePauseIsKept()
    {
        var word = _cutter.KeepLast(Kava, sentences: 2)!.Value;

        // The same bytes as before, so nothing about the sound has changed.
        Assert.True(Kava.AsSpan().EndsWith(word.Span));

        // The word takes 0.45 seconds, with a little quiet before and after it.
        Assert.InRange(SecondsOf(word), 0.6, 0.8);
    }

    [Fact]
    public void WithMoreSentencesItIsStillTheLastOne()
    {
        var word = _cutter.KeepLast(Kava, sentences: 2)!.Value;
        byte[] twice = [.. Mp3Frames.Read(Kava)!.From(0).Span, .. Mp3Frames.Read(Kava)!.From(0).Span];

        Assert.Equal(word.ToArray(), _cutter.KeepLast(twice, sentences: 4)!.Value.ToArray());
    }

    [Fact]
    public void WithoutEnoughPausesThereIsNothingToKeep()
    {
        var word = _cutter.KeepLast(Kava, sentences: 2)!.Value;

        Assert.Null(_cutter.KeepLast(word, sentences: 2));
        Assert.Null(_cutter.KeepLast(Kava, sentences: 3));
    }

    /// <summary>
    /// A frame can need up to 511 bytes of the ones before it, which are three frames here, and the sound of one more. In the
    /// file, the first sentence ends with frame 39 and the word begins with frame 57.
    /// </summary>
    [Theory]
    [InlineData(6)]
    [InlineData(7)]
    [InlineData(10)]
    public void AShortPauseStillLeavesFourFramesBeforeTheWord(int pause)
    {
        var frames = Mp3Frames.Read(Kava)!;
        var sentence = frames.From(0).Span[..^frames.From(40).Length];
        byte[] shorter = [.. sentence, .. frames.From(57 - pause).Span];

        var kept = _cutter.KeepLast(shorter, sentences: 2);

        Assert.Equal(frames.From(57 - 4).ToArray(), kept!.Value.ToArray());
    }

    [Theory]
    [InlineData(1)]
    [InlineData(2)]
    [InlineData(5)]
    public void AMomentOfSoundHasNoSentences(int count)
    {
        var frames = Mp3Frames.Read(Kava)!;

        Assert.Null(_cutter.KeepLast(frames.From(frames.Count - count), sentences: 2));
    }

    [Theory]
    [InlineData("")]
    [InlineData("ID3")]
    [InlineData("This isn't a sound")]
    public void SomethingElseThanAnMp3GivesNothing(string text) =>
        Assert.Null(_cutter.KeepLast(System.Text.Encoding.UTF8.GetBytes(text), sentences: 2));

    private static double SecondsOf(ReadOnlyMemory<byte> mp3) =>
        (double)Mp3Frames.Read(mp3)!.Count * Mp3Frames.SamplesInFrame / Mp3Frames.SampleRate;
}
