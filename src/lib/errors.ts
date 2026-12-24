import type { ConfigIssue } from './types.js';

export class ConfigError extends Error {
  readonly issues: ConfigIssue[];
  readonly exitCode: number;

  constructor(message: string, issues: ConfigIssue[] = [], exitCode = 1) {
    super(message);
    this.name = 'ConfigError';
    this.issues = issues;
    this.exitCode = exitCode;
  }
}

export class UsageError extends ConfigError {
  constructor(message: string) {
    super(message, [], 2);
    this.name = 'UsageError';
  }
}

export function formatIssues(issues: ConfigIssue[]): string {
  if (issues.length === 0) {
    return '';
  }

  const lines = [
    `Configuration is invalid (${issues.length} ${issues.length === 1 ? 'issue' : 'issues'})`,
    '',
  ];

  for (const issue of issues) {
    const location = formatLocation(issue);
    lines.push(`  ✖ ${issue.path || '(root)'}`);
    lines.push(`      ${issue.message}`);
    if (location) {
      lines.push(`      at ${location}`);
    }
    lines.push('');
  }

  return lines.join('\n').trimEnd();
}

function formatLocation(issue: ConfigIssue): string | undefined {
  if (!issue.origin) {
    return undefined;
  }
  if (issue.line !== undefined && issue.column !== undefined) {
    return `${issue.origin}:${issue.line}:${issue.column}`;
  }
  if (issue.line !== undefined) {
    return `${issue.origin}:${issue.line}`;
  }
  return issue.origin;
}
