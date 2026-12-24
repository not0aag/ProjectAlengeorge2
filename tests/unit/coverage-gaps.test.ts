import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { createMemoryIo } from '../../src/cli/io.js';
import { runCli } from '../../src/cli/run.js';
import { boot } from '../../src/app.js';
import { coerceScalar, coerceTree, parseBoolean, parseNumber } from '../../src/lib/coerce.js';
import { diffConfigs } from '../../src/lib/diff.js';
import { listConfigFiles } from '../../src/lib/discover.js';
import { exportMarkdownDocs } from '../../src/lib/docs.js';
import { runDoctor } from '../../src/lib/doctor.js';
import { parseDotenv } from '../../src/lib/dotenv.js';
import { resolveEnvironment } from '../../src/lib/environment.js';
import { formatIssues } from '../../src/lib/errors.js';
import { parseSetFlags } from '../../src/lib/flags.js';
import { colorEnabled, formatPrint } from '../../src/lib/format.js';
import { initProject } from '../../src/lib/init.js';
import { loadConfig } from '../../src/lib/load.js';
import { mergeLayer } from '../../src/lib/merge.js';
import { parseConfigFile } from '../../src/lib/parse.js';
import { camelToSnake, deletePath, flatten, setPath } from '../../src/lib/paths.js';
import { looksLikeCommittedSecret, redactConfig } from '../../src/lib/redact.js';
import { booleanish } from '../../src/lib/schema.js';
import { loadFileBackedEnv, loadSecretFiles } from '../../src/lib/secrets.js';
import { watchConfig } from '../../src/lib/watch.js';
import { makeTempProject, sampleDefault } from '../helpers.js';

describe('coverage gaps', () => {
  it('covers parsers, locators, and unsupported files', async () => {
    const dir = await makeTempProject({
      'config/app.yaml': 'server:\n  port: 3000\n',
      'config/app.toml': 'title = "root"\n\n[server]\nport = 3000\n',
      'config/empty.yaml': '',
      'config/array.json': '[1,2,3]\n',
      'notes.txt': 'nope',
    });
    const yaml = await parseConfigFile(path.join(dir, 'config/app.yaml'));
    const toml = await parseConfigFile(path.join(dir, 'config/app.toml'));
    expect(yaml.locate('server.port').line).toBe(2);
    expect(yaml.locate('missing.key')).toEqual({});
    expect(toml.locate('server.port').line).toBe(4);
    expect(toml.locate('title').line).toBe(1);
    expect((await parseConfigFile(path.join(dir, 'config/empty.yaml'))).data).toEqual({});
    await expect(parseConfigFile(path.join(dir, 'config/array.json'))).rejects.toThrow(/object/);
    await expect(parseConfigFile(path.join(dir, 'notes.txt'))).rejects.toThrow(/Unsupported/);
  });

  it('covers coerce, paths, merge, redact, and schema helpers', () => {
    expect(parseBoolean(1)).toBeUndefined();
    expect(parseNumber(3)).toBe(3);
    expect(parseNumber('')).toBeUndefined();
    expect(coerceScalar(10)).toBe(10);
    expect(coerceScalar('')).toBe('');
    expect(coerceTree(['1', '2'], [0])).toEqual([1, 2]);
    expect(coerceTree({ nested: { flag: 'yes' } }, undefined)).toEqual({ nested: { flag: true } });
    expect(flatten('plain')).toEqual({});
    expect(flatten({ empty: {} })).toEqual({ empty: {} });
    setPath({}, '', 1);
    deletePath({ a: 1 }, '');
    deletePath({ a: 1 }, 'missing.child');
    expect(camelToSnake('poolSize')).toBe('pool_size');

    const target: Record<string, unknown> = {};
    const sources = {};
    mergeLayer(target, { nested: { child: 1 }, empty: {} }, sources, {
      layer: 'file',
      origin: 'file.json',
    });
    expect(sources).toMatchObject({ 'nested.child': { origin: 'file.json' } });

    expect(redactConfig(['secret-value'], ['0'])).toEqual(['[redacted]']);
    expect(
      looksLikeCommittedSecret(
        'database.url',
        'postgres://appuser:fixturevalue12345@db.internal/app',
      ),
    ).toBe(true);
    expect(booleanish.parse('off')).toBe(false);
    expect(booleanish.parse(true)).toBe(true);
  });

  it('covers environment, dotenv, flags, errors, and docs edge cases', () => {
    const warnings: string[] = [];
    expect(resolveEnvironment(undefined, { CONFIGFORGE_ENV: 'test' }, warnings)).toBe('test');
    expect(() => resolveEnvironment(undefined, { APP_ENV: 'qa' }, warnings)).toThrow(/Unknown/);
    expect(resolveEnvironment(undefined, { NODE_ENV: 'qa' }, warnings)).toBe('development');
    expect(warnings[0]).toContain('NODE_ENV');
    expect(() => parseDotenv('=bad')).toThrow();
    expect(() => parseDotenv('1BAD=1')).toThrow(/Invalid environment key/);
    expect(parseDotenv('APP_NOTE=hello # comment')[0]?.value).toBe('hello');
    expect(() => parseSetFlags(['bad key=1'])).toThrow(/Invalid --set key/);
    expect(formatIssues([])).toBe('');
    expect(
      formatIssues([{ path: 'server.port', message: 'bad', origin: 'a.json', line: 2, column: 4 }]),
    ).toContain('a.json:2:4');
    expect(exportMarkdownDocs()).toContain('one of');
  });

  it('covers secrets helpers and missing files', async () => {
    const dir = await makeTempProject({
      'secrets/.hidden': 'nope',
      'secrets/APP_SECRETS__JWT_SECRET': 'from-prefixed-file',
      'secrets/password.txt': 'replace-me',
      'secrets/database.url': 'postgres://localhost:5432/app',
      'secrets/nested': 'TOKEN=abc\n',
    });
    await mkdir(path.join(dir, 'secrets/folder'));
    const loaded = await loadSecretFiles(path.join(dir, 'secrets'), 'APP_');
    expect(loaded).toMatchObject({
      secrets: { jwtSecret: 'from-prefixed-file' },
      database: { password: 'replace-me', url: 'postgres://localhost:5432/app' },
    });
    expect(await loadSecretFiles(path.join(dir, 'missing-secrets'), 'APP_')).toEqual({});
    expect(
      await loadFileBackedEnv({ APP_SERVER__PORT_FILE: path.join(dir, 'nope') }, 'APP_'),
    ).toEqual({});
  });

  it('covers doctor warnings and secret findings', async () => {
    const empty = await makeTempProject({});
    const emptyReport = await runDoctor({ cwd: empty, processEnv: {} });
    expect(emptyReport.checks.some((check) => check.status !== 'pass')).toBe(true);

    const dirty = await makeTempProject({
      'package.json': '{"name":"demo"}',
      'config/default.json': sampleDefault,
      'config/default.yaml': 'server:\n  port: 3000\n',
      '.env': 'APP_ENV=development\n',
      '.env.example': 'APP_SECRETS__API_KEY=fixturevalue12345\n',
      'config/production.json': JSON.stringify({
        secrets: { apiKey: 'fixturevalue12345' },
      }),
    });
    const dirtyReport = await runDoctor({ cwd: dirty, processEnv: {} });
    expect(dirtyReport.ok).toBe(false);

    const missingDefault = await makeTempProject({
      'package.json': '{"name":"demo"}',
      'config/development.json': sampleDefault,
    });
    const missingReport = await runDoctor({ cwd: missingDefault, processEnv: {} });
    expect(missingReport.checks.find((check) => check.id === 'default-config')?.status).toBe(
      'warn',
    );
    expect(await listConfigFiles(path.join(empty, 'config'))).toEqual([]);
  });

  it('covers CLI error paths and extra print modes', async () => {
    const cwd = await makeTempProject({
      'package.json': '{"name":"demo"}',
      'config/default.json': sampleDefault,
    });
    const unknown = createMemoryIo(cwd, {});
    expect(await runCli(['nope'], unknown)).toBe(2);

    const badEnv = createMemoryIo(cwd, {});
    expect(await runCli(['--cwd', cwd, '--env', 'qa', 'validate'], badEnv)).toBe(2);

    const badSet = createMemoryIo(cwd, {});
    expect(await runCli(['--cwd', cwd, '--set', 'nopath', 'print'], badSet)).toBe(2);

    const badShell = createMemoryIo(cwd, {});
    expect(await runCli(['completions', 'pwsh'], badShell)).toBe(2);

    await initProject({ cwd });
    const skipped = createMemoryIo(cwd, {});
    expect(await runCli(['--cwd', cwd, 'init'], skipped)).toBe(0);
    expect(skipped.stdoutText()).toContain('Skipped');

    const forced = createMemoryIo(cwd, {});
    expect(await runCli(['--cwd', cwd, 'init', '--force'], forced)).toBe(0);

    const jsonPrint = createMemoryIo(cwd, { APP_SECRETS__API_KEY: 'fixturevalue12345' });
    expect(
      await runCli(['--cwd', cwd, '--json', 'print', '--show-secrets', '--no-sources'], jsonPrint),
    ).toBe(0);
    expect(jsonPrint.stdoutText()).toContain('fixturevalue12345');

    const jsonValidate = createMemoryIo(cwd, {});
    expect(await runCli(['--cwd', cwd, '--json', 'validate'], jsonValidate)).toBe(0);

    const jsonDiff = createMemoryIo(cwd, {});
    expect(await runCli(['--cwd', cwd, '--json', 'diff', 'development', 'test'], jsonDiff)).toBe(0);

    const jsonDoctor = createMemoryIo(cwd, {});
    expect(await runCli(['--cwd', cwd, '--json', 'doctor'], jsonDoctor)).toBe(0);

    const resolved = await loadConfig({ cwd, environment: 'development', processEnv: {} });
    const printed = formatPrint(
      { ...resolved, warnings: ['example warning'] },
      { color: true, sources: false, redact: false },
    );
    expect(printed).toContain('example warning');
    expect(colorEnabled({ isTTY: false } as NodeJS.WriteStream)).toBe(false);
    expect(diffConfigs({ a: 1 }, { b: 2 }, { redact: false }).length).toBe(2);
  });

  it('covers watch errors and boot hot reload', async () => {
    const cwd = await makeTempProject({
      'config/default.json': sampleDefault,
      'config/development.json': JSON.stringify({
        features: { hotReload: true },
        server: { port: 3000 },
      }),
    });

    const events: string[] = [];
    const handle = await watchConfig(
      { cwd, environment: 'development', processEnv: {} },
      (event) => {
        events.push(event.type);
      },
      20,
    );
    await writeFile(path.join(cwd, 'config/development.json'), '{', 'utf8');
    await waitFor(() => events.includes('error'), 2000);
    await handle.close();
    expect(events).toContain('error');

    await writeFile(
      path.join(cwd, 'config/development.json'),
      JSON.stringify({ features: { hotReload: true }, server: { port: 3000 } }),
      'utf8',
    );
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const previous = process.env.APP_ENV;
    process.env.APP_ENV = 'development';
    try {
      const bootHandle = await boot(cwd);
      expect(bootHandle).toBeDefined();
      await bootHandle?.close();
    } finally {
      log.mockRestore();
      if (previous === undefined) {
        delete process.env.APP_ENV;
      } else {
        process.env.APP_ENV = previous;
      }
    }
  });
});

async function waitFor(predicate: () => boolean, timeoutMs: number): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (predicate()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}
