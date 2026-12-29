namespace Gandrius.Domain.Course;

public sealed class Level(int number, string name)
{
    public int Number { get; } = number;

    public string Name { get; private set; } = name;

    public void Rename(string name) => Name = name;
}
