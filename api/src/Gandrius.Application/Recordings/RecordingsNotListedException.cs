namespace Gandrius.Application.Recordings;

/// <param name="reason">For the log. It never has the key in it.</param>
public sealed class RecordingsNotListedException(string reason)
    : Exception($"The store didn't say which recordings it has: {reason}");
