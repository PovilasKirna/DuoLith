using Gandrius.Application.Progress;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Gandrius.Api.Progress;

/// <summary>Finds out which guest a request comes from: by its cookie, or by the guest key when it sends one.</summary>
internal sealed class Guests(ILearnerStore learners, NewGuestLimit newGuests, TimeProvider clock)
{
    /// <summary>A key that nobody has yet makes a new guest. Whoever sends a key gets a cookie.</summary>
    /// <returns>Either the guest or why there is none.</returns>
    public async Task<(Guid? Guest, ProblemHttpResult? Refusal)> IdentifyAsync(
        HttpContext context, string? guestKey, CancellationToken cancellationToken)
    {
        if (guestKey is null)
        {
            return await context.ReadGuestAsync() is { } known ? (known, null) : (null, Problems.UnknownGuest());
        }

        if (!GuestKey.TryRead(guestKey, out var key))
        {
            return (null, Problems.BadRequest("The guest key isn't 32 bytes in base64url."));
        }

        var guest = await learners.FindAsync(key, cancellationToken);
        if (guest is null && !newGuests.Allows(context.Connection.RemoteIpAddress))
        {
            return (null, Problems.TooManyGuests());
        }

        guest ??= await learners.CreateAsync(key, clock.GetUtcNow(), cancellationToken);
        await context.RememberGuestAsync(guest.Value);
        return (guest, null);
    }
}
