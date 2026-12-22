using FamilyMemories.Domain.Errors;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;

namespace FamilyMemories.Api.Errors;

/// <summary>
/// Turns the exceptions of the Domain into HTTP answers (Backend Design ERR-02).
/// </summary>
public sealed class DomainExceptionHandler(IProblemDetailsService problemDetails) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(
        HttpContext httpContext, Exception exception, CancellationToken cancellationToken)
    {
        // A refusal never says why (SPEC-004 FR-413)
        var problem = exception switch
        {
            UnauthorizedException => new ProblemDetails { Status = StatusCodes.Status401Unauthorized },
            ValidationException => new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Detail = exception.Message,
            },
            ForbiddenException => new ProblemDetails { Status = StatusCodes.Status403Forbidden },
            NotFoundException => new ProblemDetails { Status = StatusCodes.Status404NotFound },
            ConflictException => new ProblemDetails { Status = StatusCodes.Status409Conflict },
            TooLargeException => new ProblemDetails
            {
                Status = StatusCodes.Status413PayloadTooLarge,
                Detail = exception.Message,
            },
            UnsupportedTypeException => new ProblemDetails
            {
                Status = StatusCodes.Status415UnsupportedMediaType,
                Detail = exception.Message,
            },
            UnprocessableException => new ProblemDetails
            {
                Status = StatusCodes.Status422UnprocessableEntity,
                Detail = exception.Message,
            },
            InsufficientStorageException => new ProblemDetails
            {
                Status = StatusCodes.Status507InsufficientStorage,
                Detail = exception.Message,
            },
            _ => null,
        };
        if (problem is null)
        {
            return false;
        }

        if (exception is ICodedException coded)
        {
            problem.Extensions["code"] = coded.Code;
        }

        httpContext.Response.StatusCode = problem.Status!.Value;
        await problemDetails.TryWriteAsync(
            new ProblemDetailsContext { HttpContext = httpContext, ProblemDetails = problem });
        return true;
    }
}
