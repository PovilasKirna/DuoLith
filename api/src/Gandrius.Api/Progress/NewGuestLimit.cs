using Gandrius.Api.Hosting;

namespace Gandrius.Api.Progress;

/// <summary>For new guests. A school or an office can share an address, so it's wide.</summary>
internal sealed class NewGuestLimit() : HourlyLimit(PerHour)
{
    public const int PerHour = 100;
}
