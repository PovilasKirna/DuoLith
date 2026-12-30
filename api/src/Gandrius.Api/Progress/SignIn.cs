namespace Gandrius.Api.Progress;

/// <summary>The last time someone signed in on this browser.</summary>
/// <param name="IsStrong">
/// With a passkey or a second step, so not only with Google or a code. Whoever reads someone's emails can do those too.
/// </param>
internal sealed record SignIn(DateTimeOffset At, bool IsStrong);
