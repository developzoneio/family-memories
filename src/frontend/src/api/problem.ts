import { HttpError } from './http-client';

export type Problem =
  | 'invalidName'
  | 'notFound'
  | 'changedElsewhere'
  | 'tooManyAttempts'
  | 'connection';

const PROBLEMS: Partial<Record<number, Problem>> = {
  400: 'invalidName',
  404: 'notFound',
  409: 'changedElsewhere',
  429: 'tooManyAttempts',
};

/** What to tell a person about a failed request. The answer of the API is never shown (INT-04). */
export function getProblem(error: unknown): Problem {
  const problem =
    error instanceof HttpError ? PROBLEMS[error.status] : undefined;

  return problem ?? 'connection';
}
