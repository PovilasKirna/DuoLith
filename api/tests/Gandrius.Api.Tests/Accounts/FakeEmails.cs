using Gandrius.Application.Accounts;

namespace Gandrius.Api.Tests.Accounts;

/// <summary>Keeps the emails instead of sending them.</summary>
internal sealed class FakeEmails : IAccountEmails
{
    public List<string> Codes { get; } = [];

    public List<string> Welcomes { get; } = [];

    public List<(string Address, string Where)> Deleted { get; } = [];

    public List<(string To, string Way, string Where)> Added { get; } = [];

    public List<(string To, string Where)> Passkeys { get; } = [];

    public List<string> TwoStepsOff { get; } = [];

    public List<(string To, int Left)> RecoveryCodes { get; } = [];

    public bool IsBroken { get; set; }

    public bool CanSend { get; set; } = true;

    public Task<bool> SendCodeAsync(EmailAddress address, string digits, CancellationToken cancellationToken)
    {
        if (!IsBroken)
        {
            Codes.Add(digits);
        }

        return Task.FromResult(!IsBroken);
    }

    public Task SendWelcomeAsync(EmailAddress address, CancellationToken cancellationToken)
    {
        Welcomes.Add(address.Value);
        return IsBroken ? throw new InvalidOperationException("Something broke") : Task.CompletedTask;
    }

    public Task SendDeletedAsync(IReadOnlyList<EmailAddress> addresses, DateTimeOffset at, string where)
    {
        Deleted.AddRange(addresses.Select(address => (address.Value, where)));
        return Task.CompletedTask;
    }

    public Task SendWayAddedAsync(IReadOnlyList<EmailAddress> addresses, string way, DateTimeOffset at, string where)
    {
        Added.AddRange(addresses.Select(address => (address.Value, way, where)));
        return Task.CompletedTask;
    }

    public Task SendPasskeyAddedAsync(IReadOnlyList<EmailAddress> addresses, DateTimeOffset at, string where)
    {
        Passkeys.AddRange(addresses.Select(address => (address.Value, where)));
        return Task.CompletedTask;
    }

    public Task SendTwoStepOffAsync(IReadOnlyList<EmailAddress> addresses, DateTimeOffset at, string where)
    {
        TwoStepsOff.AddRange(addresses.Select(address => address.Value));
        return Task.CompletedTask;
    }

    public Task SendRecoveryCodeUsedAsync(IReadOnlyList<EmailAddress> addresses, int left, DateTimeOffset at, string where)
    {
        RecoveryCodes.AddRange(addresses.Select(address => (address.Value, left)));
        return Task.CompletedTask;
    }
}
