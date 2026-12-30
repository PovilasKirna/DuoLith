using Gandrius.Application.Accounts;

namespace Gandrius.Application.Reminders;

public static class ReminderAddress
{
    /// <summary>Reminders go to one address: the one that gets the codes, or else the one from Google.</summary>
    public static EmailAddress? Of(IReadOnlyList<WayToSignIn> ways) => ways
        .OrderByDescending(way => way.Way == WayToSignIn.Email)
        .Select(way => EmailAddress.TryRead(way.Address, out var address) ? address : null)
        .FirstOrDefault(address => address is not null);
}
