using YamlDotNet.Core;
using YamlDotNet.Serialization;
using YamlDotNet.Serialization.NamingConventions;

namespace Gandrius.Infrastructure;

internal static class YamlFile
{
    private static readonly IDeserializer Yaml = new DeserializerBuilder()
        .WithNamingConvention(NullNamingConvention.Instance)
        .WithEnforceRequiredMembers()
        .WithEnforceNullability()
        // Otherwise the last one replaces the others, and nobody notices.
        .WithDuplicateKeyChecking()
        .Build();

    /// <exception cref="InvalidDataException">It doesn't have the expected shape. The message names the file.</exception>
    public static T Read<T>(string path)
    {
        using var reader = File.OpenText(path);
        try
        {
            return Yaml.Deserialize<T?>(reader) ?? throw new InvalidDataException($"{path}: is empty");
        }
        catch (YamlException problem)
        {
            throw new InvalidDataException($"{path}: {problem.InnerException?.Message ?? problem.Message}", problem);
        }
    }
}
