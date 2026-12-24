import { flatten, isPlainObject } from './paths.js';
import type { ConfigObject } from './types.js';

export const REDACTED = '[redacted]';

const SECRET_KEY_PATTERN =
  /(password|passwd|secret|token|api[-_]?key|private[-_]?key|credential|authorization|auth|jwt|session)/i;

const SECRET_PATH_PATTERN = /(^|\.)(database\.url|db\.url|connectionstring|connection_string)$/i;

export function isSecretPath(path: string, extraPaths: string[] = []): boolean {
  if (extraPaths.includes(path)) {
    return true;
  }
  if (SECRET_PATH_PATTERN.test(path)) {
    return true;
  }
  const leaf = path.split('.').at(-1) ?? path;
  return SECRET_KEY_PATTERN.test(leaf) || SECRET_KEY_PATTERN.test(path);
}

export function redactValue(path: string, value: unknown, extraPaths: string[] = []): unknown {
  if (
    isSecretPath(path, extraPaths) &&
    value !== undefined &&
    value !== null &&
    value !== '' &&
    typeof value !== 'object'
  ) {
    return REDACTED;
  }
  return value;
}

export function redactConfig<T>(value: T, extraPaths: string[] = [], prefix = ''): T {
  if (Array.isArray(value)) {
    return value.map((item, index) =>
      redactConfig(item, extraPaths, prefix ? `${prefix}.${index}` : String(index)),
    ) as T;
  }

  if (isPlainObject(value)) {
    const out: ConfigObject = {};
    for (const [key, child] of Object.entries(value)) {
      const path = prefix ? `${prefix}.${key}` : key;
      if (isSecretPath(path, extraPaths) && !isPlainObject(child) && !Array.isArray(child)) {
        out[key] = child === undefined || child === null || child === '' ? child : REDACTED;
      } else {
        out[key] = redactConfig(child, extraPaths, path);
      }
    }
    return out as T;
  }

  return redactValue(prefix, value, extraPaths) as T;
}

export function secretPathsIn(value: unknown, extraPaths: string[] = []): string[] {
  return Object.keys(flatten(value)).filter((path) => isSecretPath(path, extraPaths));
}

export function looksLikeCommittedSecret(path: string, value: unknown): boolean {
  if (!isSecretPath(path) || typeof value !== 'string') {
    return false;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return false;
  }
  const placeholders = [
    'changeme',
    'change-me',
    'replace-me',
    'example',
    'placeholder',
    'your-',
    'todo',
    'xxx',
    '***',
    REDACTED,
  ];
  const lower = trimmed.toLowerCase();
  if (placeholders.some((item) => lower.includes(item))) {
    return false;
  }
  if (
    /^(postgres|mysql|mongodb):\/\/[^:]+:[^@]+@/i.test(trimmed) &&
    !trimmed.includes('localhost')
  ) {
    return true;
  }
  return (
    trimmed.length >= 12 &&
    !trimmed.includes('localhost') &&
    !trimmed.startsWith('postgres://localhost')
  );
}
