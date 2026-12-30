using Gandrius.Application.Accounts;

namespace Gandrius.Api.Accounts;

/// <summary>
/// For people who ask us to erase their data. The app itself only ever marks a learner as deleted. Finding and erasing are
/// two commands, because an address can have had several people.
/// </summary>
internal static class EraseCommands
{
    public static async Task<int> FindAsync(IServiceProvider services, string address, TextWriter output)
    {
        var found = await services.GetRequiredService<IAccountStore>().FindByAddressAsync(address, CancellationToken.None);
        foreach (var learner in found)
        {
            await output.WriteLineAsync(
                $"{learner.Id}  since {learner.CreatedAt:yyyy-MM-dd}, last here {learner.LastSeenAt:yyyy-MM-dd}"
                + (learner.IsDeleted ? ", deleted" : ""));
        }

        if (found.Count == 0)
        {
            await output.WriteLineAsync("Nobody has this address.");
        }

        return found.Count == 0 ? 1 : 0;
    }

    public static async Task<int> EraseAsync(IServiceProvider services, Guid learner, TextWriter output)
    {
        var accounts = services.GetRequiredService<IAccountStore>();
        var now = services.GetRequiredService<TimeProvider>().GetUtcNow();
        var result = await accounts.EraseAsync(learner, now, CancellationToken.None);
        await output.WriteLineAsync(result switch
        {
            { IsErased: true } => $"{learner} is erased for good.",
            { JoinedAccount: { } account } => $"Nothing is erased. {learner} has joined an account: erase {account} instead.",
            _ => $"There is no learner {learner}.",
        });
        return result.IsErased ? 0 : 1;
    }
}
