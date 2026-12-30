using Gandrius.Api.Progress;
using Gandrius.Application.Admin;
using Microsoft.AspNetCore.Http.Features;

namespace Gandrius.Api.Admin;

/// <summary>Who gets into the admin panel. It reads the role from the database each time, so taking it away works at once.</summary>
internal static class AdminAccess
{
    /// <summary>Someone who gets in can change what every learner sees, so an old cookie isn't enough.</summary>
    private static readonly TimeSpan Limit = TimeSpan.FromHours(12);

    /// <summary>Before anything reads the request, so that a wrong one doesn't tell others that there's something here.</summary>
    public static void UseAdminAccess(this WebApplication app) =>
        app.Use(async (context, next) =>
        {
            if (context.GetEndpoint()?.Metadata.GetMetadata<AdminOnly>() is null)
            {
                await next(context);
                return;
            }

            context.Response.Headers.CacheControl = "private, no-store";
            if (await FindRefusalAsync(context) is { } status)
            {
                context.Response.StatusCode = status;
                return;
            }

            await next(context);
        });

    /// <summary>Everyone without a role gets a 404 for all of the group. Each endpoint has to say who may use it.</summary>
    public static RouteGroupBuilder OnlyForMembers(this RouteGroupBuilder group) => group.WithMetadata(new AdminOnly());

    public static TBuilder Needs<TBuilder>(this TBuilder endpoint, Right right)
        where TBuilder : IEndpointConventionBuilder => endpoint.WithMetadata(new Needed(right));

    public static TBuilder NeedsAnyRole<TBuilder>(this TBuilder endpoint)
        where TBuilder : IEndpointConventionBuilder => endpoint.WithMetadata(new Needed(Right: null));

    /// <summary>Who is asking. Only for endpoints of the panel.</summary>
    public static Member ReadMember(this HttpContext context) => context.Features.GetRequiredFeature<Member>();

    private static async Task<int?> FindRefusalAsync(HttpContext context)
    {
        var needed = context.GetEndpoint()!.Metadata.GetMetadata<Needed>()
            ?? throw new InvalidOperationException($"{context.Request.Path} doesn't say who may use it");
        var services = context.RequestServices;
        if (await context.ReadLearnerAsync() is not { } learner
            || await services.GetRequiredService<IMemberStore>().FindAsync(learner.Id, context.RequestAborted)
                is not { } member)
        {
            return StatusCodes.Status404NotFound;
        }

        var now = services.GetRequiredService<TimeProvider>().GetUtcNow();
        if (await context.ReadSignInAsync() is not { IsStrong: true } signIn || now - signIn.At > Limit)
        {
            return StatusCodes.Status403Forbidden;
        }

        context.Features.Set(member);
        return needed.Right is not { } right || member.May(right) ? null : StatusCodes.Status403Forbidden;
    }

    private sealed record AdminOnly;
}

/// <param name="Right">Null when any role is enough.</param>
internal sealed record Needed(Right? Right);
