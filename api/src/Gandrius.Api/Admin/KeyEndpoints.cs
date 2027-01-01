using System.ComponentModel;
using Gandrius.Api.Accounts;
using Gandrius.Api.Progress;
using Gandrius.Application.Admin;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Gandrius.Api.Admin;

internal static class KeyEndpoints
{
    /// <summary>The keys with which Claude works on the course. See docs/design/claude-in-the-panel.md.</summary>
    public static void MapKeys(this IEndpointRouteBuilder admin)
    {
        var keys = admin.MapGroup("/keys").Needs(Right.UseClaude);
        keys.MapGet("", GetKeysAsync)
            .WithName("GetKeys")
            .WithSummary("The keys for Claude that work now, of every admin. The newest first.");
        keys.MapPost("", MakeKeyAsync)
            .WithName("MakeKey")
            .WithSummary("Makes a key for Claude. Only this answer ever has it.")
            .WithDescription("It takes a sign-in from the last ten minutes. A 403 means that it's longer ago.")
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status409Conflict);
        keys.MapDelete("/{id:guid}", EndKeyAsync)
            .WithName("EndKey")
            .WithSummary("Ends a key at once, also one of another admin.");
    }

    private static async Task<Ok<IEnumerable<KeyResponse>>> GetKeysAsync(
        IKeyStore keys, TimeProvider clock, CancellationToken cancellationToken) =>
        TypedResults.Ok((await keys.ListAsync(clock.GetUtcNow(), cancellationToken)).Select(KeyResponse.From));

    private static async Task<Results<Ok<NewKeyResponse>, ProblemHttpResult>> MakeKeyAsync(
        NewKeyRequest request, HttpContext context, IKeyStore keys, TimeProvider clock, CancellationToken cancellationToken)
    {
        if (!KeyName.TryRead(request.Name, out var name))
        {
            return TypedResults.Problem(
                $"The name needs 1 to {KeyName.MaxLength} letters.", statusCode: StatusCodes.Status400BadRequest);
        }

        var now = clock.GetUtcNow();
        var (owner, refusal) = await context.ReadOwnerAsync(request.By, now);
        if (owner is null)
        {
            return refusal!;
        }

        var key = ClaudeKey.Create();
        return await keys.AddAsync(owner, name, key, now, cancellationToken) is { } made
            ? TypedResults.Ok(new NewKeyResponse(key.ToText(), KeyResponse.From(made)))
            : TypedResults.Problem("You're no longer an admin.", statusCode: StatusCodes.Status409Conflict);
    }

    private static async Task<NoContent> EndKeyAsync(
        Guid id, IKeyStore keys, TimeProvider clock, CancellationToken cancellationToken)
    {
        await keys.EndAsync(id, clock.GetUtcNow(), cancellationToken);
        return TypedResults.NoContent();
    }
}

internal sealed record KeyResponse(
    Guid Id,
    string Name,
    [property: Description("The admin who made it. What Claude does with it is done in their name.")] string Owner,
    DateTimeOffset MadeAt,
    [property: Description("Up to five minutes late. Null when it was never used.")] DateTimeOffset? LastUsedAt,
    DateTimeOffset EndsAt)
{
    public static KeyResponse From(MadeKey key) =>
        new(key.Id, key.Name, key.Owner, key.MadeAt, key.LastUsedAt, key.EndsAt);
}

internal sealed record NewKeyRequest(
    [property: Description("Whose it will be. Another tab can have signed in someone else since, and a 409 says so.")] Guid By,
    [property: Description("What its owner calls it.")] string Name);

internal sealed record NewKeyResponse(
    [property: Description("For the header \"Authorization: Bearer\". Nobody can read it again after this.")] string Secret,
    KeyResponse Key);
