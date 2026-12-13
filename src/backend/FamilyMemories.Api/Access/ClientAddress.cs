using System.Net;
using System.Net.Sockets;

namespace FamilyMemories.Api.Access;

/// <summary>
/// Which address an attempt is counted against (SPEC-004 plan DEC-404). Never logged or stored.
/// </summary>
public sealed class ClientAddress
{
    private const string CLIENT_ADDRESS_HEADER = "CF-Connecting-IP";
    private const string UNKNOWN_ADDRESS = "unknown";

    // One home or phone usually gets a whole /64, so its addresses count as one (security review F1, #78)
    private const int IPV6_NETWORK_BYTES = 8;
    private const string IPV6_NETWORK_SUFFIX = "/64";

    /// <summary>
    /// The address an attempt is counted against: IPv4 as it is, IPv6 by its /64 network.
    /// </summary>
    public string GetPartition(HttpContext context)
    {
        // Trustworthy because only the Cloudflare tunnel can reach the app (plan DEC-404)
        var address = context.Request.Headers[CLIENT_ADDRESS_HEADER].ToString();
        if (string.IsNullOrEmpty(address) == true)
        {
            address = context.Connection.RemoteIpAddress?.ToString() ?? UNKNOWN_ADDRESS;
        }

        return ToPartition(address);
    }

    /// <summary>
    /// The partition of one address. Text that is not an address is its own partition.
    /// </summary>
    public string ToPartition(string address)
    {
        if (IPAddress.TryParse(address, out var parsed) == false)
        {
            return address;
        }

        if (parsed.IsIPv4MappedToIPv6 == true)
        {
            return parsed.MapToIPv4().ToString();
        }

        if (parsed.AddressFamily != AddressFamily.InterNetworkV6)
        {
            return parsed.ToString();
        }

        var bytes = parsed.GetAddressBytes();
        Array.Clear(bytes, IPV6_NETWORK_BYTES, bytes.Length - IPV6_NETWORK_BYTES);
        return new IPAddress(bytes) + IPV6_NETWORK_SUFFIX;
    }
}
