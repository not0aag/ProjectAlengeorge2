import { describe, expect, it } from 'vitest';
import { makeTempProject, sampleDefault } from '../helpers.js';
import { createMemoryIo } from '../../src/cli/io.js';
import { runCli } from '../../src/cli/run.js';
import { REDACTED } from '../../src/lib/redact.js';

describe('CLI', () => {
  it('prints help and version', async () => {
    const io = createMemoryIo(process.cwd());
    expect(await runCli(['--help'], io)).toBe(0);
    expect(io.stdoutText()).toContain('project-config');
    const versionIo = createMemoryIo(process.cwd());
    expect(await runCli(['--version'], versionIo)).toBe(0);
    expect(versionIo.stdoutText()).toMatch(/\d+\.\d+\.\d+/);
  });

  it('runs init, validate, print, diff, doctor, and schema', async () => {
    const cwd = await makeTempProject({ 'package.json': '{"name":"demo"}' });
    const initIo = createMemoryIo(cwd);
    expect(await runCli(['init'], initIo)).toBe(0);
    expect(initIo.stdoutText()).toContain('Created');

    const validateIo = createMemoryIo(cwd, {});
    expect(await runCli(['--cwd', cwd, '--env', 'staging', 'validate'], validateIo)).toBe(0);
    expect(validateIo.stdoutText()).toContain('valid for staging');

    const printIo = createMemoryIo(cwd, { APP_SECRETS__API_KEY: 'should-not-leak-value' });
    expect(await runCli(['--cwd', cwd, '--env', 'development', 'print'], printIo)).toBe(0);
    expect(printIo.stdoutText()).toContain(REDACTED);
    expect(printIo.stdoutText()).not.toContain('should-not-leak-value');

    const diffIo = createMemoryIo(cwd, {});
    expect(await runCli(['--cwd', cwd, 'diff', 'development', 'production'], diffIo)).toBe(0);
    expect(diffIo.stdoutText()).toContain('server.port');

    const doctorIo = createMemoryIo(cwd, {});
    expect(await runCli(['--cwd', cwd, 'doctor'], doctorIo)).toBe(0);
    expect(doctorIo.stdoutText()).toContain('Doctor');

    const schemaIo = createMemoryIo(cwd, {});
    expect(await runCli(['schema'], schemaIo)).toBe(0);
    expect(schemaIo.stdoutText()).toContain('"$schema"');

    const mdIo = createMemoryIo(cwd, {});
    expect(await runCli(['schema', '--markdown'], mdIo)).toBe(0);
    expect(mdIo.stdoutText()).toContain('server.port');
  });

  it('returns a non-zero exit code for invalid config', async () => {
    const cwd = await makeTempProject({
      'config/default.json': sampleDefault,
      'config/development.json': JSON.stringify({ server: { port: 'nope' } }),
    });
    const io = createMemoryIo(cwd, {});
    const code = await runCli(['--cwd', cwd, '--env', 'development', 'validate'], io);
    expect(code).toBe(1);
    expect(io.stderrText()).toMatch(/server\.port|invalid/i);
  });

  it('supports JSON output, --set overrides, and completions', async () => {
    const cwd = await makeTempProject({
      'config/default.json': sampleDefault,
    });
    const io = createMemoryIo(cwd, {});
    expect(await runCli(['--cwd', cwd, '--json', '--set', 'server.port=4444', 'print'], io)).toBe(
      0,
    );
    const payload = JSON.parse(io.stdoutText()) as { config: { server: { port: number } } };
    expect(payload.config.server.port).toBe(4444);

    const completionIo = createMemoryIo(cwd, {});
    expect(await runCli(['completions', 'bash'], completionIo)).toBe(0);
    expect(completionIo.stdoutText()).toContain('complete -F');
  });
});
