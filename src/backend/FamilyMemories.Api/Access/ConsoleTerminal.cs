using System.Text;

namespace FamilyMemories.Api.Access;

public sealed class ConsoleTerminal : ITerminal
{
    public bool IsKeyboard => Console.IsInputRedirected == false;

    public string Ask(string question)
    {
        Console.Write(question);
        return Console.ReadLine() ?? string.Empty;
    }

    public string AskHidden(string question)
    {
        Console.Write(question);
        var answer = new StringBuilder();
        for (var key = Console.ReadKey(intercept: true); key.Key != ConsoleKey.Enter; key = Console.ReadKey(true))
        {
            if (key.Key == ConsoleKey.Backspace)
            {
                answer.Length = Math.Max(0, answer.Length - 1);
            }
            else if (char.IsControl(key.KeyChar) == false)
            {
                answer.Append(key.KeyChar);
            }
        }

        Console.WriteLine();
        return answer.ToString();
    }

    public void Say(string message)
    {
        Console.WriteLine(message);
    }
}
