namespace Gandrius.Application.Recordings;

/// <param name="reason">For the log. It never has the key in it.</param>
public sealed class RecordingNotSavedException(string hash, string reason)
    : Exception($"The recording {hash} wasn't saved: {reason}");
