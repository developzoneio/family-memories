using FamilyMemories.Api.Access;

namespace FamilyMemories.IntegrationTests.Access;

/// <summary>
/// Which address an attempt is counted against (SPEC-004 plan DEC-404; security review F1).
/// </summary>
public sealed class ClientAddressTests
{
    private readonly ClientAddress _clientAddress = new();

    [Theory]
    [InlineData("203.0.113.7", "203.0.113.7")]
    [InlineData("::ffff:203.0.113.7", "203.0.113.7")]
    [InlineData("2001:db8:1:2::1", "2001:db8:1:2::/64")]
    [InlineData("2001:db8:1:2:aaaa:bbbb:cccc:dddd", "2001:db8:1:2::/64")]
    [InlineData("2001:DB8:1:3::1", "2001:db8:1:3::/64")]
    [InlineData("not an address", "not an address")]
    public void ToPartition_CountsIpv6ByItsNetwork(string address, string partition)
    {
        Assert.Equal(partition, _clientAddress.ToPartition(address));
    }
}
