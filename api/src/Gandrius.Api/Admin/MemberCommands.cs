using Gandrius.Application.Admin;

namespace Gandrius.Api.Admin;

/// <summary>For the first admin, because nobody is in the panel yet to do it. Also for when the only one lost every key.</summary>
internal static class MemberCommands
{
    public static async Task<int> MakeAdminAsync(
        IServiceProvider services, Guid learner, string text, TextWriter output)
    {
        if (!MemberName.TryRead(text, out var name))
        {
            await output.WriteLineAsync($"The name needs 1 to {MemberName.MaxLength} letters.");
            return 1;
        }

        var now = services.GetRequiredService<TimeProvider>().GetUtcNow();
        var outcome = await services.GetRequiredService<IMemberStore>()
            .MakeAdminAsync(learner, name, now, CancellationToken.None);
        await output.WriteLineAsync(outcome switch
        {
            MakeAdminOutcome.Made => $"{name} is an admin now. They sign in again with a passkey or a second step, and open /admin.",
            MakeAdminOutcome.IsAlready => "They are an admin already. Nothing has changed.",
            MakeAdminOutcome.NoKey => "They need a passkey or two-step sign-in first. Both are in the settings of the site.",
            _ => $"There is no account {learner}. \"find <address>\" shows the id for an address.",
        });
        return outcome is MakeAdminOutcome.Made or MakeAdminOutcome.IsAlready ? 0 : 1;
    }
}
