import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { ZodType } from 'zod';
import { coerceTree } from './coerce.js';
import { builtinDefaults } from './defaults.js';
import { discoverDotenvFiles, findConfigFile, pathExists } from './discover.js';
import { dotenvToConfig, parseDotenv } from './dotenv.js';
import { resolveEnvironment } from './environment.js';
import { ConfigError } from './errors.js';
import { mergeLayer, seedSources } from './merge.js';
import { parseConfigFile } from './parse.js';
import { clone, flatten, isPlainObject } from './paths.js';
import { appConfigSchema, type AppConfig } from './schema.js';
import { loadFileBackedEnv, loadSecretFiles } from './secrets.js';
import type { ConfigObject, Environment, LoadOptions, ResolvedConfig, SourceRef } from './types.js';
import { validateConfig } from './validate.js';

const DEFAULT_PREFIX = 'APP';

export async function loadConfig(options: LoadOptions = {}): Promise<ResolvedConfig<AppConfig>> {
  return loadConfigWithSchema(appConfigSchema, options);
}

export async function loadConfigWithSchema<T>(
  schema: ZodType<T>,
  options: LoadOptions = {},
): Promise<ResolvedConfig<T>> {
  const cwd = path.resolve(options.cwd ?? process.cwd());
  const processEnv = options.processEnv ?? process.env;
  const warnings: string[] = [];
  const environment = resolveEnvironment(options.environment, processEnv, warnings);
  const prefix = (options.envPrefix ?? DEFAULT_PREFIX).replace(/_+$/, '');
  const configDir = path.resolve(cwd, options.configDir ?? 'config');
  const secretsDir = path.resolve(cwd, options.secretsDir ?? 'secrets');
  const defaults = (options.defaults ?? builtinDefaults()) as ConfigObject;

  const raw: ConfigObject = {};
  const sources: Record<string, SourceRef> = {};
  const files: string[] = [];
  const locators: Record<string, (keyPath: string) => { line?: number; column?: number }> = {};

  const defaultSource: SourceRef = { layer: 'default', origin: 'defaults' };
  mergeLayer(raw, clone(defaults), sources, defaultSource);
  seedSources(raw, sources, defaultSource);

  await applyNamedConfigFile('default', configDir, raw, sources, files, locators);
  if (options.loadDotenv !== false) {
    await applyDotenvFiles(cwd, environment, prefix, raw, sources, files);
  }
  await applyNamedConfigFile(environment, configDir, raw, sources, files, locators);
  await applyNamedConfigFile('local', configDir, raw, sources, files, locators);

  if (options.loadSecrets !== false) {
    const fileSecrets = await loadFileBackedEnv(processEnv, `${prefix}_`);
    if (Object.keys(fileSecrets).length > 0) {
      mergeLayer(raw, fileSecrets, sources, { layer: 'secret', origin: '*_FILE' });
    }
    const dirSecrets = await loadSecretFiles(secretsDir, `${prefix}_`);
    if (Object.keys(dirSecrets).length > 0) {
      mergeLayer(raw, dirSecrets, sources, { layer: 'secret', origin: secretsDir });
      files.push(secretsDir);
    }
  }

  const envLayer = envToConfig(processEnv, `${prefix}_`);
  if (Object.keys(envLayer.config).length > 0) {
    mergeLayer(raw, envLayer.config, sources, { layer: 'env', origin: 'process.env' });
    for (const [keyPath, envName] of Object.entries(envLayer.names)) {
      sources[keyPath] = { layer: 'env', origin: envName };
    }
  }

  if (options.overrides && Object.keys(options.overrides).length > 0) {
    mergeLayer(raw, options.overrides, sources, { layer: 'cli', origin: 'cli' });
  }

  if (isPlainObject(raw.app)) {
    raw.app.environment = environment;
    sources['app.environment'] = sources['app.environment'] ?? {
      layer: 'default',
      origin: 'environment',
    };
  }

  const coerced = coerceTree(raw, defaults) as ConfigObject;
  const config = validateConfig<T>(coerced, { schema, sources, locators });

  collectUnknownKeyWarnings(coerced, defaults, warnings);

  return {
    config,
    environment,
    cwd,
    files,
    sources,
    warnings,
    raw: coerced,
  };
}

async function applyNamedConfigFile(
  stem: string,
  configDir: string,
  raw: ConfigObject,
  sources: Record<string, SourceRef>,
  files: string[],
  locators: Record<string, (keyPath: string) => { line?: number; column?: number }>,
): Promise<void> {
  const filePath = await findConfigFile(configDir, stem);
  if (!filePath) {
    return;
  }
  const parsed = await parseConfigFile(filePath);
  files.push(filePath);
  locators[filePath] = parsed.locate;
  mergeLayer(raw, parsed.data, sources, { layer: 'file', origin: filePath });
}

async function applyDotenvFiles(
  cwd: string,
  environment: Environment,
  prefix: string,
  raw: ConfigObject,
  sources: Record<string, SourceRef>,
  files: string[],
): Promise<void> {
  const dotenvFiles = await discoverDotenvFiles(cwd, environment);
  for (const filePath of dotenvFiles) {
    const contents = await readFile(filePath, 'utf8');
    const entries = parseDotenv(contents, filePath);
    const { config, lines } = dotenvToConfig(entries, `${prefix}_`);
    files.push(filePath);
    mergeLayer(raw, config, sources, { layer: 'dotenv', origin: filePath });
    for (const [keyPath, line] of Object.entries(lines)) {
      sources[keyPath] = { layer: 'dotenv', origin: filePath, line };
    }
  }
}

function envToConfig(
  processEnv: NodeJS.ProcessEnv,
  prefix: string,
): { config: ConfigObject; names: Record<string, string> } {
  const entries = Object.entries(processEnv)
    .filter((entry): entry is [string, string] => typeof entry[1] === 'string')
    .map(([key, value]) => ({ key, value, line: 1 }));
  const { config } = dotenvToConfig(entries, prefix);
  const names: Record<string, string> = {};
  for (const [key, value] of Object.entries(processEnv)) {
    if (typeof value !== 'string') {
      continue;
    }
    const mapped = dotenvToConfig([{ key, value, line: 1 }], prefix);
    for (const keyPath of Object.keys(flatten(mapped.config))) {
      names[keyPath] = key;
    }
  }
  return { config, names };
}

function collectUnknownKeyWarnings(
  raw: ConfigObject,
  defaults: ConfigObject,
  warnings: string[],
): void {
  const known = new Set(Object.keys(flatten(defaults)));
  for (const keyPath of Object.keys(flatten(raw))) {
    const top = keyPath.split('.')[0] ?? keyPath;
    if (
      ![...known].some((knownPath) => knownPath === keyPath || knownPath.startsWith(`${keyPath}.`))
    ) {
      if (!known.has(keyPath) && !isKnownPrefix(keyPath, known) && !known.has(top)) {
        warnings.push(`Unknown config key "${keyPath}" is not part of the default schema.`);
      }
    }
  }
}

function isKnownPrefix(keyPath: string, known: Set<string>): boolean {
  for (const knownPath of known) {
    if (
      knownPath === keyPath ||
      knownPath.startsWith(`${keyPath}.`) ||
      keyPath.startsWith(`${knownPath}.`)
    ) {
      return true;
    }
  }
  return false;
}

export async function configFileExists(cwd: string, configDir = 'config'): Promise<boolean> {
  return pathExists(path.resolve(cwd, configDir));
}

export function assertLoaded(result: ResolvedConfig): void {
  if (!result.config) {
    throw new ConfigError('Configuration failed to load');
  }
}
