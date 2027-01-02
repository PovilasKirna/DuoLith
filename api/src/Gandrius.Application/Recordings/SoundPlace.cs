namespace Gandrius.Application.Recordings;

/// <summary>What plays a recording: a text, or that text in a talk when someone with this voice says it.</summary>
/// <param name="Text">As <see cref="SpokenText.KeyOf"/> writes it.</param>
/// <param name="InTalksBy">Null for a text that isn't in a talk.</param>
public sealed record SoundPlace(string Text, Voice? InTalksBy = null);
