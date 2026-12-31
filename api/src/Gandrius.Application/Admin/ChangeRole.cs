namespace Gandrius.Application.Admin;

/// <summary>Gives someone a role or takes it away, and then tells them and every admin.</summary>
public sealed class ChangeRole(IPeopleStore people, IRoleEmails emails, TimeProvider clock)
{
    // Both go on when the browser hangs up, so that everyone hears about it.
    public Task<RoleOutcome> GiveAsync(Guid by, Guid learnerId, MemberName name, Role role) =>
        TellAsync(now => people.GiveRoleAsync(by, learnerId, name, role, now, CancellationToken.None));

    public Task<RoleOutcome> TakeAsync(Guid by, Guid learnerId) =>
        TellAsync(now => people.TakeRoleAsync(by, learnerId, now, CancellationToken.None));

    private async Task<RoleOutcome> TellAsync(Func<DateTimeOffset, Task<RoleChange>> change)
    {
        var now = clock.GetUtcNow();
        var (outcome, news) = await change(now);
        if (news is not null)
        {
            await emails.SendAsync(news, now);
        }

        return outcome;
    }
}
