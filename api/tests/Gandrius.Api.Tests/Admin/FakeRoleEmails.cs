using System.Collections.Concurrent;
using Gandrius.Application.Admin;

namespace Gandrius.Api.Tests.Admin;

internal sealed class FakeRoleEmails : IRoleEmails
{
    /// <summary>Such as "Lina: null > Editor by Ona".</summary>
    public ConcurrentQueue<string> Sent { get; } = [];

    public ConcurrentQueue<RoleNews> News { get; } = [];

    public Task SendAsync(RoleNews news, DateTimeOffset at)
    {
        News.Enqueue(news);
        Sent.Enqueue($"{news.Name}: {news.Before?.ToString() ?? "null"} > {news.After?.ToString() ?? "null"} by {news.By}");
        return Task.CompletedTask;
    }
}
