using Gandrius.Application.Recordings;

namespace Gandrius.Application.Tests.Recordings;

public sealed class RecordingOrderTests
{
    [Theory]
    [InlineData("kav[a]", RecordingWay.WordsBefore, " Čia yra kava. Kava. ", null, 19, 2)]
    [InlineData("Kada tavo gimtadienis?", RecordingWay.Alone, "Kada tavo gimtadienis?", null, 22, 1)]
    [InlineData("kava", RecordingWay.Sentence, "Čia yra kava.", "Here is coffee.", 13, 1)]
    public void ItCostsOneCreditForEachLetterThatIsRead(
        string text, RecordingWay way, string reads, string? meaning, int credits, int sentences)
    {
        var order = Read(text, way, reads, meaning)!;

        Assert.Equal((credits, sentences), (order.Credits, order.Sentences));
    }

    [Fact]
    public void OnlyASentenceSaysMoreThanItsText()
    {
        Assert.Equal(
            new Recording("kava", "a1", Voice.Rima, RecordingWay.WordsBefore),
            Read("Kava", RecordingWay.WordsBefore, "Čia yra kava. Kava.", "Ignored")!.ToRecording("a1"));
        Assert.Equal(
            new Recording("kava", "a1", Voice.Rima, RecordingWay.Sentence, Says: "Čia yra kava.", Meaning: "Here is coffee."),
            Read("kava", RecordingWay.Sentence, "Čia yra kava.", "Here is coffee.")!.ToRecording("a1"));
    }

    [Theory]
    [InlineData("kava", RecordingWay.Alone, "Arbata.", null)]
    [InlineData("kava", RecordingWay.Alone, "Čia yra kava.", null)]
    [InlineData("kava", RecordingWay.Alone, "[whispers] Kava.", null)]
    [InlineData("kava", RecordingWay.WordsBefore, "Kava.", null)]
    [InlineData("kava", RecordingWay.WordsBefore, "Kava. Čia yra kava.", null)]
    [InlineData("kava", RecordingWay.Sentence, "Čia yra kava.", null)]
    [InlineData("kava", RecordingWay.Sentence, "Kava.", "Coffee.")]
    [InlineData("kava", RecordingWay.Sentence, "Čia yra kavamalė.", "Here is a coffee grinder.")]
    [InlineData("kava", RecordingWay.List, "Kava. Arbata.", null)]
    [InlineData("...", RecordingWay.Alone, "...", null)]
    public void WhatDoesNotFitIsNotPaidFor(string text, RecordingWay way, string reads, string? meaning) =>
        Assert.Null(Read(text, way, reads, meaning));

    [Fact]
    public void ItHasALimit()
    {
        var before = string.Join(' ', Enumerable.Repeat("Labas.", 27));

        Assert.NotNull(Read("kava", RecordingWay.WordsBefore, $"{before} Kava.", null));
        Assert.Null(Read("kava", RecordingWay.WordsBefore, $"{before} Labas. Kava.", null));
    }

    private static RecordingOrder? Read(string text, RecordingWay way, string reads, string? meaning) =>
        RecordingOrder.Read(Guid.NewGuid(), text, Voice.Rima, way, reads, meaning);
}
