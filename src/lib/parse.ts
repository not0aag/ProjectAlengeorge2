import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { parse as parseToml } from 'smol-toml';
import { parse as parseYaml, LineCounter } from 'yaml';
import { ConfigError } from './errors.js';
import { isPlainObject } from './paths.js';
import type { ConfigObject } from './types.js';

export interface ParsedFile {
  path: string;
  data: ConfigObject;
  locate: (keyPath: string) => { line?: number; column?: number };
}

export async function parseConfigFile(filePath: string): Promise<ParsedFile> {
  const contents = await readFile(filePath, 'utf8');
  const ext = path.extname(filePath).toLowerCase();

  try {
    if (ext === '.json') {
      return parseJsonFile(filePath, contents);
    }
    if (ext === '.yaml' || ext === '.yml') {
      return parseYamlFile(filePath, contents);
    }
    if (ext === '.toml') {
      return parseTomlFile(filePath, contents);
    }
  } catch (error) {
    if (error instanceof ConfigError) {
      throw error;
    }
    throw wrapParseError(filePath, contents, error);
  }

  throw new ConfigError(`Unsupported config format: ${filePath}`, [
    {
      path: filePath,
      message: `Supported extensions are .json, .yaml, .yml, and .toml`,
      origin: filePath,
    },
  ]);
}

function parseJsonFile(filePath: string, contents: string): ParsedFile {
  let parsed: unknown;
  try {
    parsed = JSON.parse(contents) as unknown;
  } catch (error) {
    throw wrapParseError(filePath, contents, error);
  }
  const data = assertObject(filePath, parsed);
  return {
    path: filePath,
    data,
    locate: (keyPath) => locateJsonKey(contents, keyPath),
  };
}

function parseYamlFile(filePath: string, contents: string): ParsedFile {
  const lineCounter = new LineCounter();
  let parsed: unknown;
  try {
    parsed = parseYaml(contents, { lineCounter, prettyErrors: true }) as unknown;
  } catch (error) {
    throw wrapParseError(filePath, contents, error);
  }
  const data = parsed === null || parsed === undefined ? {} : assertObject(filePath, parsed);
  return {
    path: filePath,
    data,
    locate: (keyPath) => locateYamlKey(contents, keyPath, lineCounter),
  };
}

function parseTomlFile(filePath: string, contents: string): ParsedFile {
  let parsed: unknown;
  try {
    parsed = parseToml(contents) as unknown;
  } catch (error) {
    throw wrapParseError(filePath, contents, error);
  }
  const data = assertObject(filePath, parsed);
  return {
    path: filePath,
    data,
    locate: (keyPath) => locateTomlKey(contents, keyPath),
  };
}

function assertObject(filePath: string, value: unknown): ConfigObject {
  if (!isPlainObject(value)) {
    throw new ConfigError(`Config file must contain an object: ${filePath}`, [
      {
        path: filePath,
        message: 'Top-level config values must be a JSON/YAML/TOML object',
        origin: filePath,
        line: 1,
      },
    ]);
  }
  return value;
}

function wrapParseError(filePath: string, contents: string, error: unknown): ConfigError {
  const message = error instanceof Error ? error.message : String(error);
  const position = extractPosition(message);
  const lineInfo =
    position !== undefined
      ? positionToLine(contents, position)
      : (extractLineColumn(message) ?? extractYamlLine(error));

  return new ConfigError(`Failed to parse ${filePath}`, [
    {
      path: filePath,
      message,
      origin: filePath,
      line: lineInfo?.line,
      column: lineInfo?.column,
    },
  ]);
}

function extractPosition(message: string): number | undefined {
  const match = /position\s+(\d+)/i.exec(message);
  return match ? Number(match[1]) : undefined;
}

function extractLineColumn(message: string): { line: number; column?: number } | undefined {
  const match = /line\s+(\d+)(?:\s+column\s+(\d+))?/i.exec(message);
  if (!match) {
    return undefined;
  }
  return {
    line: Number(match[1]),
    column: match[2] ? Number(match[2]) : undefined,
  };
}

function extractYamlLine(error: unknown): { line: number; column?: number } | undefined {
  if (typeof error === 'object' && error !== null && 'linePos' in error) {
    const linePos = (error as { linePos?: Array<{ line: number; col: number }> }).linePos;
    const first = linePos?.[0];
    if (first) {
      return { line: first.line, column: first.col };
    }
  }
  return undefined;
}

export function positionToLine(
  contents: string,
  position: number,
): { line: number; column: number } {
  const slice = contents.slice(0, Math.max(0, position));
  const lines = slice.split(/\r?\n/);
  return {
    line: lines.length,
    column: (lines.at(-1)?.length ?? 0) + 1,
  };
}

function locateJsonKey(contents: string, keyPath: string): { line?: number; column?: number } {
  const leaf = keyPath.split('.').at(-1);
  if (!leaf) {
    return {};
  }
  const pattern = new RegExp(`"${escapeRegExp(leaf)}"\\s*:`);
  const lines = contents.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? '';
    const match = pattern.exec(line);
    if (match) {
      return { line: i + 1, column: match.index + 1 };
    }
  }
  return {};
}

function locateYamlKey(
  contents: string,
  keyPath: string,
  _lineCounter: LineCounter,
): { line?: number; column?: number } {
  const leaf = keyPath.split('.').at(-1);
  if (!leaf) {
    return {};
  }
  const pattern = new RegExp(`^\\s*${escapeRegExp(leaf)}\\s*:`);
  const lines = contents.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    if (pattern.test(lines[i] ?? '')) {
      return { line: i + 1, column: 1 };
    }
  }
  return {};
}

function locateTomlKey(contents: string, keyPath: string): { line?: number; column?: number } {
  const parts = keyPath.split('.');
  const leaf = parts.at(-1);
  if (!leaf) {
    return {};
  }
  const table = parts.slice(0, -1).join('.');
  const lines = contents.split(/\r?\n/);
  let inTable = table.length === 0;
  for (let i = 0; i < lines.length; i += 1) {
    const line = (lines[i] ?? '').trim();
    const tableMatch = /^\[([^\]]+)\]$/.exec(line);
    if (tableMatch) {
      inTable = tableMatch[1] === table;
      continue;
    }
    if (inTable && new RegExp(`^${escapeRegExp(leaf)}\\s*=`).test(line)) {
      return { line: i + 1, column: 1 };
    }
  }
  return {};
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
