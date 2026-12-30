namespace Gandrius.Infrastructure.Accounts;

/// <summary>A code that was sent. It stays for a day, to count them.</summary>
internal sealed class EmailCode
{
    /// <summary>Of the secret that the browser has.</summary>
    public required byte[] BrowserHash { get; init; }

    public required byte[] AddressHash { get; init; }

    public required byte[] VisitorHash { get; init; }

    public required byte[] CodeHash { get; init; }

    public required DateTimeOffset CreatedAt { get; init; }

    public int WrongTries { get; set; }

    /// <summary>Used, tried too often, or replaced by a newer one.</summary>
    public DateTimeOffset? EndedAt { get; set; }
}
