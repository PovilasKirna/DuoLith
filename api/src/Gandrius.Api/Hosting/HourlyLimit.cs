using System.Net;
using System.Threading.RateLimiting;

namespace Gandrius.Api.Hosting;

/// <summary>
/// Keeps one address from filling the database. Each container counts for itself, and starts at nothing when it starts.
/// </summary>
internal abstract class HourlyLimit(int perHour) : IDisposable
{
    private readonly PartitionedRateLimiter<IPAddress> _limiter = PartitionedRateLimiter.Create<IPAddress, IPAddress>(
        address => RateLimitPartition.GetFixedWindowLimiter(
            address,
            _ => new FixedWindowRateLimiterOptions { PermitLimit = perHour, Window = TimeSpan.FromHours(1) }));

    public bool Allows(IPAddress? address)
    {
        using var lease = _limiter.AttemptAcquire(Visitor.HomeOf(address));
        return lease.IsAcquired;
    }

    public void Dispose() => _limiter.Dispose();
}
