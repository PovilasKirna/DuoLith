using Gandrius.Application.Recordings;
using NLayer;

namespace Gandrius.Infrastructure.Recordings;

/// <summary>Finds the pauses in the sound, and cuts the mp3 inside one of them.</summary>
internal sealed class SentenceCutter : ISentenceCutter
{
    /// <summary>40 dB under the loudest that an mp3 can be.</summary>
    private const float Quiet = 0.01f;

    private const int SamplesInStep = Mp3Frames.SampleRate / 100;

    /// <summary>In steps of 10 milliseconds. Inside a word it's also quiet for a moment, before a "k" or a "t".</summary>
    private const int ShortestPause = 15;

    /// <summary>Less than that is a click.</summary>
    private const int ShortestSound = 12;

    /// <summary>
    /// About a tenth of a second. A frame can need bytes of the three before it, and the sound of the one before it. So the
    /// first few can be silent, and that has to be over before the word begins. The shortest pause is always long enough.
    /// </summary>
    private const int FramesBefore = 4;

    public ReadOnlyMemory<byte>? KeepLast(ReadOnlyMemory<byte> mp3, int sentences)
    {
        ArgumentOutOfRangeException.ThrowIfLessThan(sentences, 2);
        if (Mp3Frames.Read(mp3) is not { } frames)
        {
            return null;
        }

        // One frame alone can't be read, and has no room for two sentences.
        var pauses = frames.Count > FramesBefore ? FindPauses(Decode(frames.From(0))) : [];
        if (pauses.Count < sentences - 1)
        {
            return null;
        }

        var last = pauses.OrderByDescending(pause => pause.Length).Take(sentences - 1).MaxBy(pause => pause.Start)!;
        var word = FrameAt(last.Start + last.Length);
        return frames.From(word - FramesBefore);
    }

    private static int FrameAt(int step) => step * SamplesInStep / Mp3Frames.SamplesInFrame;

    /// <returns>For each step, whether there's something to hear.</returns>
    private static List<bool> Decode(ReadOnlyMemory<byte> mp3)
    {
        using var decoder = new MpegFile(new MemoryStream(mp3.ToArray()));
        var samples = new float[SamplesInStep * decoder.Channels];
        var steps = new List<bool>();
        while (Fill(decoder, samples) is > 0 and var count)
        {
            steps.Add(samples.AsSpan(0, count).ContainsAnyExceptInRange(-Quiet, Quiet));
        }

        return steps;
    }

    private static int Fill(MpegFile decoder, float[] samples)
    {
        var count = 0;
        while (count < samples.Length && decoder.ReadSamples(samples, count, samples.Length - count) is > 0 and var read)
        {
            count += read;
        }

        return count;
    }

    /// <summary>Those with enough to hear before and after them. The quiet at both ends isn't one.</summary>
    private static List<Pause> FindPauses(List<bool> steps)
    {
        var pauses = new List<Pause>();
        var heard = 0;
        var toHear = steps.Count(isSound => isSound);
        for (var at = 0; at < steps.Count;)
        {
            var end = steps.IndexOf(!steps[at], at) is >= 0 and var next ? next : steps.Count;
            if (steps[at])
            {
                heard += end - at;
            }
            else if (end - at >= ShortestPause && heard >= ShortestSound && toHear - heard >= ShortestSound)
            {
                pauses.Add(new Pause(at, end - at));
            }

            at = end;
        }

        return pauses;
    }

    private sealed record Pause(int Start, int Length);
}
