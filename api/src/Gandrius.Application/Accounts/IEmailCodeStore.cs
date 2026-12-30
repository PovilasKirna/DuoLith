namespace Gandrius.Application.Accounts;

/// <summary>The codes that people get by email to sign in.</summary>
public interface IEmailCodeStore
{
    /// <summary>
    /// Makes a code, and ends the one that the address had. Someone who asks too often has to wait: an address, because
    /// it could be someone else's, and a visitor, so that nobody uses up the emails we can send.
    /// </summary>
    /// <param name="visitor">Where the request comes from. Only a hash of it is kept, for a day.</param>
    Task<CodeRequest> CreateAsync(
        EmailAddress address, string visitor, DateTimeOffset now, CancellationToken cancellationToken);

    /// <summary>A wrong code, or another address, counts as a try. A right one can be used until it's ended.</summary>
    Task<CodeCheck> CheckAsync(
        EmailAddress address, BrowserSecret browser, string code, DateTimeOffset now, CancellationToken cancellationToken);

    /// <returns>False when it had ended already, so that a code signs in only once.</returns>
    Task<bool> EndAsync(BrowserSecret browser, DateTimeOffset now, CancellationToken cancellationToken);
}

/// <param name="Code">Null when it's too soon.</param>
/// <param name="Wait">How long until the next one, if it's too soon.</param>
public sealed record CodeRequest(NewCode? Code, TimeSpan Wait);

/// <param name="Digits">Six of them.</param>
public sealed record NewCode(string Digits, BrowserSecret Browser);

/// <param name="TriesLeft">Zero when the code no longer works, whether it's right or not.</param>
public sealed record CodeCheck(bool IsRight, int TriesLeft);
