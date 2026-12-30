using System.Text.Json;
using System.Text.Json.Serialization.Metadata;

namespace Gandrius.Api;

internal static class MissingKind
{
    /// <summary>
    /// Makes an object without its kind a mistake in the request. By default the reader tries to make the abstract type,
    /// and that's an unexpected error.
    /// </summary>
    public static void RefuseMissingKind(this JsonSerializerOptions options) =>
        options.TypeInfoResolver = options.TypeInfoResolver?.WithAddedModifier(type =>
        {
            if (type is { Type.IsAbstract: true, PolymorphismOptions: { } polymorphism })
            {
                type.CreateObject = () =>
                    throw new JsonException($"\"{polymorphism.TypeDiscriminatorPropertyName}\" is missing.");
            }
        });
}
