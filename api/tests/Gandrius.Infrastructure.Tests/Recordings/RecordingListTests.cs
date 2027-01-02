using Gandrius.Application.Recordings;
using Gandrius.Infrastructure.Recordings;
using Gandrius.Tests.Support;

namespace Gandrius.Infrastructure.Tests.Recordings;

public sealed class RecordingListTests : IDisposable
{
    private static readonly RecordingFile Abc = new("abc"u8.ToArray());

    private readonly DirectoryInfo _folder = Directory.CreateTempSubdirectory("gandrius-recordings-");

    public void Dispose() => _folder.Delete(recursive: true);

    [Fact]
    public void ReadsHowEachWasMade()
    {
        var recordings = Read($$"""
            katė: { hash: {{Abc.Hash}}, voice: alice, way: words-before, number: 45 }
            kava: { hash: {{Abc.Hash}}, voice: zilvinas, way: sentence, says: Čia yra kava., meaning: This is coffee. }
            """);

        Assert.Equal(
            [
                new Recording("katė", Abc.Hash, Voice.Alice, RecordingWay.WordsBefore, 45),
                new Recording("kava", Abc.Hash, Voice.Zilvinas, RecordingWay.Sentence, null, "Čia yra kava.", "This is coffee."),
            ],
            recordings);
    }

    [Theory]
    [InlineData("Katė.: { hash: HASH, voice: alice, way: alone }", "\"Katė.\" should be written as \"katė\"")]
    [InlineData("katė: { hash: abc, voice: alice, way: alone }", "\"katė\" needs the SHA-256 of its sound")]
    [InlineData("katė: { hash: HASH, voice: Alise, way: alone }", "has \"Alise\", which isn't one of rima, zilvinas, alice")]
    [InlineData("katė: { hash: HASH, voice: alice, way: 1 }", "isn't one of alone, list, words-before, sentence")]
    [InlineData("katė: { hash: HASH, voice: alice, way: sentence, says: Čia yra katė. }", "needs both says and meaning")]
    [InlineData("katė: { hash: HASH, voice: alice }", "recordings.yaml")]
    [InlineData("katė:", "recordings.yaml: \"katė\" has no recording after it")]
    [InlineData("# katė", "recordings.yaml: is empty")]
    public void SaysWhatIsWrong(string line, string problem) =>
        Assert.Contains(
            problem,
            Assert.Throws<InvalidDataException>(() => Read(line.Replace("HASH", Abc.Hash, StringComparison.Ordinal))).Message,
            StringComparison.Ordinal);

    [Fact]
    public void ATextCanHaveOneForEachVoice()
    {
        Assert.Empty(RecordingList.ReadByVoice(_folder.FullName));

        var recordings = ReadByVoice($$"""
            katė:
              - { hash: {{Abc.Hash}}, voice: rima, way: alone }
              - { hash: {{Abc.Hash}}, voice: zilvinas, way: words-before }
            """);

        Assert.Equal(
            [
                new Recording("katė", Abc.Hash, Voice.Rima, RecordingWay.Alone),
                new Recording("katė", Abc.Hash, Voice.Zilvinas, RecordingWay.WordsBefore),
            ],
            recordings);
    }

    [Theory]
    [InlineData("{ hash: HASH, voice: rima, way: list }, { hash: HASH, voice: rima, way: alone }", "has two recordings by rima")]
    [InlineData("{ hash: HASH, voice: rima, way: sentence, says: Čia katė., meaning: A cat. }", "says more than that")]
    [InlineData("{ hash: HASH, voice: rima, way: sentence }", "says more than that")]
    [InlineData("{ hash: abc, voice: rima, way: alone }", "recordings-by-voice.yaml: \"katė\" needs the SHA-256")]
    public void SaysWhatIsWrongWithOneForATalk(string recordings, string problem) =>
        AssertWrongByVoice($"katė: [{recordings}]", problem);

    [Theory]
    [InlineData("katė:", "\"katė\" has no recording after it")]
    [InlineData("katė: [null]", "\"katė\" has no recording after it")]
    [InlineData("# katė", "is empty")]
    [InlineData("katė: [{ hash: HASH, voice: rima, way: alone }]\nkatė: [{ hash: HASH, voice: zilvinas, way: alone }]", "duplicate key katė")]
    public void SaysWhatIsWrongWithTheFileForTalks(string list, string problem) => AssertWrongByVoice(list, problem);

    private void AssertWrongByVoice(string list, string problem)
    {
        var wrong = Assert.Throws<InvalidDataException>(() => ReadByVoice(list.Replace("HASH", Abc.Hash, StringComparison.Ordinal)));
        Assert.Contains("recordings-by-voice.yaml", wrong.Message, StringComparison.Ordinal);
        Assert.Contains(problem, wrong.Message, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public void FindsASoundByItsVoiceAndNumber()
    {
        Directory.CreateDirectory(Path.Combine(_folder.FullName, "voice", "alice"));
        File.WriteAllText(Path.Combine(_folder.FullName, "voice", "alice", "0045.mp3"), "abc");
        var recording = new Recording("katė", Abc.Hash, Voice.Alice, RecordingWay.Alone, 45);

        Assert.Equal(Abc.Hash, RecordingList.FindSound(_folder.FullName, recording)?.Hash);
        Assert.Null(RecordingList.FindSound(_folder.FullName, recording with { Voice = Voice.Will }));
        Assert.Null(RecordingList.FindSound(_folder.FullName, recording with { Number = null }));
    }

    [Fact]
    public void EveryRecordingInTheRepositoryIsTheOneOnTheList()
    {
        var recordings = RecordingList.Read(RealCourse.Root);

        Assert.True(recordings.Count >= 1040);
        Assert.All(
            recordings.Where(recording => recording.Number is not null),
            recording => Assert.Equal(recording.Hash, RecordingList.FindSound(RealCourse.Root, recording)?.Hash));
    }

    private IReadOnlyList<Recording> Read(string list)
    {
        Write("recordings.yaml", list);
        return RecordingList.Read(_folder.FullName);
    }

    private IReadOnlyList<Recording> ReadByVoice(string list)
    {
        Write("recordings-by-voice.yaml", list);
        return RecordingList.ReadByVoice(_folder.FullName);
    }

    private void Write(string file, string list)
    {
        Directory.CreateDirectory(Path.Combine(_folder.FullName, "course"));
        File.WriteAllText(Path.Combine(_folder.FullName, "course", file), list);
    }
}
