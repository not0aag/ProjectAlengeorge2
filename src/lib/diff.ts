import { flatten } from './paths.js';
import { redactValue } from './redact.js';
import type { DiffEntry } from './types.js';

export function diffConfigs(
  left: unknown,
  right: unknown,
  options: { redact?: boolean } = { redact: true },
): DiffEntry[] {
  const leftFlat = flatten(left);
  const rightFlat = flatten(right);
  const paths = new Set([...Object.keys(leftFlat), ...Object.keys(rightFlat)]);
  const entries: DiffEntry[] = [];

  for (const path of [...paths].sort()) {
    const hasLeft = path in leftFlat;
    const hasRight = path in rightFlat;
    const leftValue = options.redact === false ? leftFlat[path] : redactValue(path, leftFlat[path]);
    const rightValue =
      options.redact === false ? rightFlat[path] : redactValue(path, rightFlat[path]);

    if (hasLeft && !hasRight) {
      entries.push({ path, kind: 'removed', left: leftValue });
      continue;
    }
    if (!hasLeft && hasRight) {
      entries.push({ path, kind: 'added', right: rightValue });
      continue;
    }
    if (
      !Object.is(leftFlat[path], rightFlat[path]) &&
      stringify(leftFlat[path]) !== stringify(rightFlat[path])
    ) {
      entries.push({ path, kind: 'changed', left: leftValue, right: rightValue });
    }
  }

  return entries;
}

function stringify(value: unknown): string {
  return JSON.stringify(value);
}

export function formatDiff(entries: DiffEntry[]): string {
  if (entries.length === 0) {
    return 'No differences.';
  }
  return entries
    .map((entry) => {
      if (entry.kind === 'added') {
        return `+ ${entry.path} = ${formatValue(entry.right)}`;
      }
      if (entry.kind === 'removed') {
        return `- ${entry.path} = ${formatValue(entry.left)}`;
      }
      return `~ ${entry.path}: ${formatValue(entry.left)} → ${formatValue(entry.right)}`;
    })
    .join('\n');
}

function formatValue(value: unknown): string {
  return typeof value === 'string' ? value : JSON.stringify(value);
}
