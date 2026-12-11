using FamilyMemories.Api.Access;

namespace FamilyMemories.IntegrationTests.Infrastructure;

/// <summary>
/// A person at the keyboard who gives prepared answers.
/// </summary>
public sealed class FakeTerminal(params string[] answers) : ITerminal
{
    private readonly Queue<string> _answers = new(answers);

    public bool IsKeyboard => true;

    /// <summary>
    /// For each question, whether the answer was hidden while typing.
    /// </summary>
    public List<bool> HiddenAnswers { get; } = [];

    /// <summary>
    /// Everything the program showed.
    /// </summary>
    public List<string> Shown { get; } = [];

    public string Ask(string question)
    {
        return Answer(question, isHidden: false);
    }

    public string AskHidden(string question)
    {
        return Answer(question, isHidden: true);
    }

    public void Say(string message)
    {
        Shown.Add(message);
    }

    private string Answer(string question, bool isHidden)
    {
        Shown.Add(question);
        HiddenAnswers.Add(isHidden);
        return _answers.Dequeue();
    }
}
