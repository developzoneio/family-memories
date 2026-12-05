using System.Collections.Concurrent;
using Microsoft.Extensions.Logging;

namespace FamilyMemories.IntegrationTests.Infrastructure;

/// <summary>
/// One log entry written by the API under test, with the trace ID of its scope when there is one.
/// </summary>
public sealed record CapturedLogEntry(
    string Category,
    LogLevel Level,
    string Message,
    string? Exception,
    string? TraceId);

/// <summary>
/// Keeps every log entry of one API instance in memory, so tests can check what the API logs (LOG-01, LOG-02).
/// </summary>
public sealed class LogCaptureProvider : ILoggerProvider, ISupportExternalScope
{
    private const string TRACE_ID_KEY = "TraceId";

    private readonly ConcurrentQueue<CapturedLogEntry> _entries = new();

    private IExternalScopeProvider _scopeProvider = new LoggerExternalScopeProvider();

    public IReadOnlyList<CapturedLogEntry> Entries => _entries.ToArray();

    public void Clear()
    {
        _entries.Clear();
    }

    public ILogger CreateLogger(string categoryName)
    {
        return new CapturingLogger(categoryName, this);
    }

    public void SetScopeProvider(IExternalScopeProvider scopeProvider)
    {
        _scopeProvider = scopeProvider;
    }

    public void Dispose()
    {
    }

    private void Add<TState>(
        string category,
        LogLevel level,
        TState state,
        Exception? exception,
        Func<TState, Exception?, string> formatter)
    {
        _entries.Enqueue(new CapturedLogEntry(
            category, level, formatter(state, exception), exception?.ToString(), FindTraceId()));
    }

    private string? FindTraceId()
    {
        string? traceId = null;
        _scopeProvider.ForEachScope(
            (scope, _) =>
            {
                if (scope is IEnumerable<KeyValuePair<string, object?>> values)
                {
                    foreach (var value in values)
                    {
                        if (value.Key == TRACE_ID_KEY)
                        {
                            traceId = value.Value?.ToString();
                        }
                    }
                }
            },
            (object?)null);
        return traceId;
    }

    private sealed class CapturingLogger(string category, LogCaptureProvider provider) : ILogger
    {
        public IDisposable? BeginScope<TState>(TState state)
            where TState : notnull
        {
            return provider._scopeProvider.Push(state);
        }

        public bool IsEnabled(LogLevel logLevel)
        {
            return logLevel != LogLevel.None;
        }

        public void Log<TState>(
            LogLevel logLevel,
            EventId eventId,
            TState state,
            Exception? exception,
            Func<TState, Exception?, string> formatter)
        {
            provider.Add(category, logLevel, state, exception, formatter);
        }
    }
}
