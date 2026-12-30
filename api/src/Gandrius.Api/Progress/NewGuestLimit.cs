using System.Net;
using System.Net.Sockets;
using System.Threading.RateLimiting;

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
            HomeOf(address),
            _ => new FixedWindowRateLimiterOptions { PermitLimit = PerHour, Window = TimeSpan.FromHours(1) }));

    public bool Allows(IPAddress? address)
    {
        using var lease = _limiter.AttemptAcquire(address ?? IPAddress.None);
        return lease.IsAcquired;
    }

    public void Dispose() => _limiter.Dispose();

    /// <summary>One connection gets 2^64 addresses of IPv6, which differ in the last 8 bytes.</summary>
    private static IPAddress HomeOf(IPAddress address)
    {
        if (address.IsIPv4MappedToIPv6)
        {
            return address.MapToIPv4();
        }

        return address.AddressFamily == AddressFamily.InterNetworkV6
            ? new IPAddress([.. address.GetAddressBytes()[..8], .. new byte[8]])
            : address;
    }
}
