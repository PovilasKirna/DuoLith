using Gandrius.Application.Admin;

namespace Gandrius.Infrastructure.Email;

internal sealed class RoleEmails(IEmailSender sender) : IRoleEmails
{
    public Task SendAsync(RoleNews news, DateTimeOffset at)
    {
        var when = at.InWords();
        var change = news.After is { } after ? $"is {InWords(after)} now" : $"is no longer {InWords(news.Before)}";
        return Task.WhenAll(
            sender.SendToAllAsync(news.Person, news.After is null ? "RoleTaken" : "RoleGiven", new()
            {
                ["role"] = InWords(news.After ?? news.Before),
                ["by"] = news.By,
                ["when"] = when,
            }),
            sender.SendToAllAsync(news.Admins, "RoleChanged", new()
            {
                ["news"] = $"{news.Name} {change}",
                ["by"] = news.By,
                ["when"] = when,
            }));
    }

    private static string InWords(Role? role) => role switch
    {
        Role.Editor => "an editor",
        Role.Admin => "an admin",
        _ => throw new ArgumentOutOfRangeException(nameof(role), role, "It has no name"),
    };
}
