using System.Net;
using System.Threading.RateLimiting;
using Gandrius.Api.Hosting;

namespace Gandrius.Api.Progress;

/// <summary>
/// Keeps one address from filling the database with guests. A school or an office can share an address, so it's wide.
/// Each container counts for itself, and starts at nothing when it starts.
/// </summary>
internal sealed class NewGuestLimit : IDisposable
{
    public const int PerHour = 100;

    private readonly PartitionedRateLimiter<IPAddress> _limiter = PartitionedRateLimiter.Create<IPAddress, IPAddress>(
        address => RateLimitPartition.GetFixedWindowLimiter(
            address,
            _ => new FixedWindowRateLimiterOptions { PermitLimit = PerHour, Window = TimeSpan.FromHours(1) }));

    public bool Allows(IPAddress? address)
    {
        using var lease = _limiter.AttemptAcquire(Visitor.HomeOf(address));
        return lease.IsAcquired;
    }

    public void Dispose() => _limiter.Dispose();
}
