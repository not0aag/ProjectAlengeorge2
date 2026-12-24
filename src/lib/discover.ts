import { access, readdir } from 'node:fs/promises';
import path from 'node:path';
import { ConfigError } from './errors.js';

export const CONFIG_EXTENSIONS = ['.json', '.yaml', '.yml', '.toml'] as const;

export async function pathExists(target: string): Promise<boolean> {
  try {
    await access(target);
    return true;
  } catch {
    return false;
  }
}

export async function findConfigFile(configDir: string, stem: string): Promise<string | undefined> {
  const matches: string[] = [];
  for (const ext of CONFIG_EXTENSIONS) {
    const candidate = path.join(configDir, `${stem}${ext}`);
    if (await pathExists(candidate)) {
      matches.push(candidate);
    }
  }

  if (matches.length > 1) {
    throw new ConfigError(`Multiple config files found for "${stem}"`, [
      {
        path: stem,
        message: `Keep a single format for ${stem}.* ; found ${matches
          .map((file) => path.basename(file))
          .join(', ')}`,
        origin: configDir,
      },
    ]);
  }

  return matches[0];
}

export async function listConfigFiles(configDir: string): Promise<string[]> {
  if (!(await pathExists(configDir))) {
    return [];
  }
  const entries = await readdir(configDir);
  return entries
    .filter((name) => CONFIG_EXTENSIONS.some((ext) => name.endsWith(ext)))
    .map((name) => path.join(configDir, name))
    .sort();
}

export async function discoverDotenvFiles(cwd: string, environment: string): Promise<string[]> {
  const candidates = ['.env', `.env.${environment}`, '.env.local'];
  const found: string[] = [];
  for (const name of candidates) {
    const filePath = path.join(cwd, name);
    if (await pathExists(filePath)) {
      found.push(filePath);
    }
  }
  return found;
}
