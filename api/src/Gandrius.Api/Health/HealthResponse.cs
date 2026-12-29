namespace Gandrius.Api.Health;

/// <param name="Commit">The commit this deployment was built from. Missing when the host doesn't say.</param>
internal sealed record HealthResponse(string Status, string Version, string? Commit);
