using System.Net;
using System.Net.Sockets;

namespace Gandrius.Api.Hosting;

internal static class Visitor
{
    /// <summary>
    /// The same for everything one connection sends. It gets 2^64 addresses of IPv6, which differ in the last 8 bytes.
    /// </summary>
    public static IPAddress HomeOf(IPAddress? address)
    {
        if (address is null)
        {
            return IPAddress.None;
        }

        if (address.IsIPv4MappedToIPv6)
        {
            return address.MapToIPv4();
        }

        return address.AddressFamily == AddressFamily.InterNetworkV6
            ? new IPAddress([.. address.GetAddressBytes()[..8], .. new byte[8]])
            : address;
    }
}
