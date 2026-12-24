import type { ZodType } from 'zod';
import { ConfigError, formatIssues } from './errors.js';
import type { ConfigIssue, ConfigObject, SourceRef } from './types.js';

export interface ValidateOptions {
  schema: ZodType;
  sources?: Record<string, SourceRef>;
  locators?: Record<string, (path: string) => { line?: number; column?: number }>;
}

export function validateConfig<T>(value: ConfigObject, options: ValidateOptions): T {
  const result = options.schema.safeParse(value);
  if (result.success) {
    return result.data as T;
  }

  const issues: ConfigIssue[] = result.error.issues.map((issue) => {
    const path = issue.path.map(String).join('.');
    const source = path ? options.sources?.[path] : undefined;
    const locator = source?.origin ? options.locators?.[source.origin] : undefined;
    const located = locator && path ? locator(path) : {};
    return {
      path: path || '(root)',
      message: humanizeIssue(issue.message, issue),
      origin: source?.origin,
      line: located.line ?? source?.line,
      column: located.column ?? source?.column,
      layer: source?.layer,
    };
  });

  throw new ConfigError(formatIssues(issues), issues);
}

function humanizeIssue(message: string, issue: { code?: string; path: PropertyKey[] }): string {
  if (issue.code === 'invalid_type' && message.includes('received NaN')) {
    return 'Expected a number, received a non-numeric value';
  }
  if (issue.code === 'invalid_type' && message.includes('received undefined')) {
    return 'Required value is missing';
  }
  return message;
}
