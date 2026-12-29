using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Gandrius.Infrastructure.Database;

internal sealed class SetUpDeploymentTable : IEntityTypeConfiguration<SetUpDeployment>
{
    public void Configure(EntityTypeBuilder<SetUpDeployment> builder) =>
        builder.ToTable("set_up_deployments", "course").HasKey(deployment => deployment.Id);
}
