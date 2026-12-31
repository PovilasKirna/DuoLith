using Gandrius.Api.Hosting;

namespace Gandrius.Api.Reports;

internal sealed class ReportLimit() : HourlyLimit(PerHour)
{
    public const int PerHour = 20;
}
