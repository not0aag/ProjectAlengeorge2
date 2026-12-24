import { ConfigError } from './errors.js';
import { coerceScalar } from './coerce.js';
import { setPath, snakeToCamel } from './paths.js';
import type { ConfigObject } from './types.js';

export interface DotenvEntry {
  key: string;
  value: string;
  line: number;
}

export function parseDotenv(contents: string, origin = '.env'): DotenvEntry[] {
  const entries: DotenvEntry[] = [];
  const lines = contents.split(/\r?\n/);

  for (let index = 0; index < lines.length; index += 1) {
    const raw = lines[index] ?? '';
    const lineNumber = index + 1;
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }

    const withoutExport = trimmed.startsWith('export ') ? trimmed.slice(7).trim() : trimmed;
    const eq = withoutExport.indexOf('=');
    if (eq <= 0) {
      throw new ConfigError(`Invalid assignment in ${origin}`, [
        {
          path: origin,
          message: `Expected KEY=value, received "${trimmed}"`,
          origin,
          line: lineNumber,
        },
      ]);
    }

    const key = withoutExport.slice(0, eq).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
      throw new ConfigError(`Invalid environment key in ${origin}`, [
        {
          path: key,
          message: `Environment variable names must match /^[A-Za-z_][A-Za-z0-9_]*$/`,
          origin,
          line: lineNumber,
        },
      ]);
    }

    const value = parseDotenvValue(withoutExport.slice(eq + 1), origin, lineNumber);
    entries.push({ key, value, line: lineNumber });
  }

  return entries;
}

function parseDotenvValue(raw: string, origin: string, line: number): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    return '';
  }

  const quote = trimmed[0];
  if (quote === '"' || quote === "'") {
    if (!trimmed.endsWith(quote) || trimmed.length === 1) {
      throw new ConfigError(`Unterminated quoted value in ${origin}`, [
        {
          path: origin,
          message: 'Quoted values must end with a matching quote',
          origin,
          line,
        },
      ]);
    }
    const inner = trimmed.slice(1, -1);
    if (quote === '"') {
      return inner
        .replace(/\\n/g, '\n')
        .replace(/\\r/g, '\r')
        .replace(/\\t/g, '\t')
        .replace(/\\"/g, '"')
        .replace(/\\\\/g, '\\');
    }
    return inner;
  }

  const hash = trimmed.search(/\s+#/);
  return (hash === -1 ? trimmed : trimmed.slice(0, hash)).trim();
}

export function dotenvToConfig(
  entries: DotenvEntry[],
  prefix: string,
): { config: ConfigObject; lines: Record<string, number> } {
  const config: ConfigObject = {};
  const lines: Record<string, number> = {};
  const normalizedPrefix = prefix.endsWith('_') ? prefix : `${prefix}_`;

  for (const entry of entries) {
    if (isReservedEnvKey(entry.key)) {
      continue;
    }
    const path = envKeyToPath(entry.key, normalizedPrefix);
    if (!path) {
      continue;
    }
    setPath(config, path, coerceScalar(entry.value));
    lines[path] = entry.line;
  }

  return { config, lines };
}

export function isReservedEnvKey(key: string): boolean {
  const upper = key.toUpperCase();
  return upper === 'APP_ENV' || upper === 'CONFIGFORGE_ENV';
}

export function envKeyToPath(key: string, prefix: string): string | undefined {
  const upperPrefix = prefix.toUpperCase();
  const upperKey = key.toUpperCase();
  if (!upperKey.startsWith(upperPrefix)) {
    return undefined;
  }
  const rest = key.slice(prefix.length);
  if (!rest) {
    return undefined;
  }
  return rest
    .split('__')
    .filter(Boolean)
    .map((segment) => snakeToCamel(segment))
    .join('.');
}
