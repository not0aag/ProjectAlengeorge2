import { describe, expect, it } from 'vitest';
import { makeTempProject, sampleDefault } from '../helpers.js';
import { diffConfigs, formatDiff } from '../../src/lib/diff.js';
import { runDoctor } from '../../src/lib/doctor.js';
import { exportJsonSchema, exportMarkdownDocs } from '../../src/lib/docs.js';
import { initProject } from '../../src/lib/init.js';
import { generateCompletions } from '../../src/lib/completions.js';
import { parseSetFlags } from '../../src/lib/flags.js';
import { formatIssues } from '../../src/lib/errors.js';
import { formatBanner, formatDoctor, formatPrint } from '../../src/lib/format.js';
import { loadConfig } from '../../src/lib/load.js';
import { REDACTED } from '../../src/lib/redact.js';

describe('diff', () => {
  it('reports changed keys and redacts secrets', () => {
    const entries = diffConfigs(
      { server: { port: 3000 }, secrets: { apiKey: 'aaa' } },
      { server: { port: 8080 }, secrets: { apiKey: 'bbb' }, log: { level: 'warn' } },
    );
    expect(entries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: 'server.port', kind: 'changed' }),
        expect.objectContaining({ path: 'log.level', kind: 'added' }),
        expect.objectContaining({ path: 'secrets.apiKey', left: REDACTED, right: REDACTED }),
      ]),
    );
    expect(formatDiff([])).toBe('No differences.');
    expect(formatDiff(entries)).toContain('server.port');
  });
});

describe('schema export', () => {
  it('exports JSON Schema and Markdown docs', () => {
    const json = exportJsonSchema();
    expect(json.type).toBe('object');
    expect(exportMarkdownDocs()).toContain('server.port');
  });
});

describe('init and doctor', () => {
  it('scaffolds files and reports a healthy project', async () => {
    const cwd = await makeTempProject({
      'package.json': '{"name":"demo"}',
    });
    const first = await initProject({ cwd });
    expect(first.created.length).toBeGreaterThan(3);
    const second = await initProject({ cwd });
    expect(second.skipped.length).toBeGreaterThan(0);
    const report = await runDoctor({ cwd, processEnv: {} });
    expect(report.ok).toBe(true);
    expect(formatDoctor(report)).toContain('Doctor found no blocking issues.');
  });

  it('fails doctor when config files are invalid', async () => {
    const cwd = await makeTempProject({
      'package.json': '{"name":"demo"}',
      'config/default.json': '{',
    });
    const report = await runDoctor({ cwd, processEnv: {} });
    expect(report.ok).toBe(false);
  });
});

describe('cli helpers', () => {
  it('parses --set flags and completions', () => {
    expect(parseSetFlags(['server.port=4000', 'log.pretty=false'])).toEqual({
      server: { port: 4000 },
      log: { pretty: false },
    });
    expect(() => parseSetFlags(['nope'])).toThrow(/Invalid --set/);
    expect(generateCompletions('bash')).toContain('project-config');
    expect(generateCompletions('zsh')).toContain('compdef');
    expect(generateCompletions('fish')).toContain('complete -c');
    expect(() => generateCompletions('pwsh')).toThrow(/Unsupported shell/);
  });

  it('formats print output with redaction and sources', async () => {
    const cwd = await makeTempProject({
      'config/default.json': sampleDefault,
      '.env': 'APP_SECRETS__API_KEY=fixturevalue12345\n',
    });
    const resolved = await loadConfig({ cwd, environment: 'development', processEnv: {} });
    const printed = formatPrint(resolved, { redact: true, sources: true, color: false });
    expect(printed).toContain(REDACTED);
    expect(printed).not.toContain('fixturevalue12345');
    expect(printed).toContain('server.port');
    expect(formatBanner(resolved, '1.0.0')).toContain('Project setup complete!');
    expect(
      formatIssues([{ path: 'server.port', message: 'bad', origin: 'file.json', line: 3 }]),
    ).toContain('file.json:3');
  });
});
