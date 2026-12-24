import type { ConfigObject } from './types.js';

export function isPlainObject(value: unknown): value is ConfigObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function getPath(source: unknown, path: string): unknown {
  if (!path) {
    return source;
  }
  const parts = path.split('.');
  let current: unknown = source;
  for (const part of parts) {
    if (!isPlainObject(current) || !(part in current)) {
      return undefined;
    }
    current = current[part];
  }
  return current;
}

export function setPath(target: ConfigObject, path: string, value: unknown): void {
  const parts = path.split('.').filter(Boolean);
  if (parts.length === 0) {
    return;
  }

  let current: ConfigObject = target;
  for (let i = 0; i < parts.length - 1; i += 1) {
    const part = parts[i]!;
    const next = current[part];
    if (!isPlainObject(next)) {
      current[part] = {};
    }
    current = current[part] as ConfigObject;
  }
  current[parts[parts.length - 1]!] = value;
}

export function deletePath(target: ConfigObject, path: string): void {
  const parts = path.split('.').filter(Boolean);
  if (parts.length === 0) {
    return;
  }

  let current: ConfigObject = target;
  for (let i = 0; i < parts.length - 1; i += 1) {
    const part = parts[i]!;
    const next = current[part];
    if (!isPlainObject(next)) {
      return;
    }
    current = next;
  }
  delete current[parts[parts.length - 1]!];
}

export function flatten(
  value: unknown,
  prefix = '',
  out: Record<string, unknown> = {},
): Record<string, unknown> {
  if (isPlainObject(value)) {
    const keys = Object.keys(value);
    if (keys.length === 0 && prefix) {
      out[prefix] = value;
      return out;
    }
    for (const key of keys) {
      const next = prefix ? `${prefix}.${key}` : key;
      flatten(value[key], next, out);
    }
    return out;
  }

  if (prefix) {
    out[prefix] = value;
  }
  return out;
}

export function collectPaths(value: unknown, prefix = ''): string[] {
  return Object.keys(flatten(value, prefix));
}

export function clone<T>(value: T): T {
  return structuredClone(value);
}

export function snakeToCamel(input: string): string {
  return input.toLowerCase().replace(/_([a-z0-9])/g, (_, char: string) => char.toUpperCase());
}

export function camelToSnake(input: string): string {
  return input.replace(/[A-Z]/g, (char) => `_${char.toLowerCase()}`);
}
