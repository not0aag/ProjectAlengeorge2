import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { coerceScalar } from './coerce.js';
import { envKeyToPath, dotenvToConfig, parseDotenv } from './dotenv.js';
import { pathExists } from './discover.js';
import { setPath, snakeToCamel } from './paths.js';
import type { ConfigObject } from './types.js';

export async function loadSecretFiles(secretsDir: string, prefix: string): Promise<ConfigObject> {
  if (!(await pathExists(secretsDir))) {
    return {};
  }

  const config: ConfigObject = {};
  const entries = await readdir(secretsDir, { withFileTypes: true });

  for (const entry of entries) {
    if (!entry.isFile() || entry.name.startsWith('.')) {
      continue;
    }
    const raw = (await readFile(path.join(secretsDir, entry.name), 'utf8')).trim();
    const mapped =
      envKeyToPath(entry.name, prefix.endsWith('_') ? prefix : `${prefix}_`) ??
      secretNameToPath(entry.name);
    if (!mapped) {
      continue;
    }
    setPath(config, mapped, coerceSecretValue(raw));
  }

  return config;
}

export async function loadFileBackedEnv(
  processEnv: NodeJS.ProcessEnv,
  prefix: string,
): Promise<ConfigObject> {
  const synthetic: Array<{ key: string; value: string; line: number }> = [];

  for (const [key, filePath] of Object.entries(processEnv)) {
    if (!key.endsWith('_FILE') || !filePath) {
      continue;
    }
    const envKey = key.slice(0, -5);
    if (!(await pathExists(filePath))) {
      continue;
    }
    const value = (await readFile(filePath, 'utf8')).trim();
    synthetic.push({ key: envKey, value, line: 1 });
  }

  return dotenvToConfig(synthetic, prefix).config;
}

function secretNameToPath(name: string): string | undefined {
  const cleaned = name.replace(/\.(txt|secret)$/i, '');
  if (!cleaned) {
    return undefined;
  }
  if (cleaned.includes('__')) {
    return cleaned
      .split('__')
      .filter(Boolean)
      .map((segment) => snakeToCamel(segment))
      .join('.');
  }
  if (cleaned.includes('.')) {
    return cleaned;
  }
  const camel = cleaned.includes('_') ? snakeToCamel(cleaned) : cleaned;
  if (camel === 'password') {
    return 'database.password';
  }
  if (camel === 'url' || camel === 'databaseUrl') {
    return 'database.url';
  }
  return `secrets.${camel}`;
}

function coerceSecretValue(raw: string): unknown {
  if (raw.includes('\n') && raw.includes('=')) {
    const parsed = parseDotenv(raw, 'secret');
    if (parsed.length === 1 && parsed[0]) {
      return coerceScalar(parsed[0].value);
    }
  }
  return coerceScalar(raw);
}
