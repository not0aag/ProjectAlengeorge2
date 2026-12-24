import { describe, expect, it } from 'vitest';
import { makeTempProject, sampleDefault } from '../helpers.js';
import { loadConfig } from '../../src/lib/load.js';
import { ConfigError } from '../../src/lib/errors.js';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

describe('loadConfig precedence', () => {
  it('applies defaults < files < env < CLI', async () => {
    const cwd = await makeTempProject({
      'config/default.json': sampleDefault,
      'config/development.json': JSON.stringify({
        server: { port: 3100 },
        log: { level: 'debug' },
      }),
    });

    const fromFile = await loadConfig({
      cwd,
      environment: 'development',
      processEnv: {},
    });
    expect(fromFile.config.server.port).toBe(3100);
    expect(fromFile.config.log.level).toBe('debug');

    const fromEnv = await loadConfig({
      cwd,
      environment: 'development',
      processEnv: { APP_SERVER__PORT: '3200' },
    });
    expect(fromEnv.config.server.port).toBe(3200);
    expect(fromEnv.sources['server.port']?.layer).toBe('env');

    const fromCli = await loadConfig({
      cwd,
      environment: 'development',
      processEnv: { APP_SERVER__PORT: '3200' },
      overrides: { server: { port: 3300 } },
    });
    expect(fromCli.config.server.port).toBe(3300);
    expect(fromCli.sources['server.port']?.layer).toBe('cli');
  });

  it('loads dotenv files beneath process env', async () => {
    const cwd = await makeTempProject({
      'config/default.json': sampleDefault,
      '.env': 'APP_SERVER__PORT=3400\nAPP_LOG__LEVEL=warn\n',
      '.env.development': 'APP_LOG__PRETTY=false\n',
    });
    const resolved = await loadConfig({
      cwd,
      environment: 'development',
      processEnv: { APP_SERVER__PORT: '3500' },
    });
    expect(resolved.config.server.port).toBe(3500);
    expect(resolved.config.log.level).toBe('warn');
    expect(resolved.config.log.pretty).toBe(false);
  });

  it('loads YAML and TOML environment files', async () => {
    const yamlDir = await makeTempProject({
      'config/default.yaml': 'server:\n  port: 3000\n  host: 127.0.0.1\n',
      'config/staging.yaml': 'server:\n  port: 8080\n',
    });
    const yamlResolved = await loadConfig({
      cwd: yamlDir,
      environment: 'staging',
      processEnv: {},
    });
    expect(yamlResolved.config.server.port).toBe(8080);

    const tomlDir = await makeTempProject({
      'config/default.toml': '[server]\nport = 3000\nhost = "127.0.0.1"\n',
      'config/production.toml': '[server]\nport = 9090\n',
    });
    const tomlResolved = await loadConfig({
      cwd: tomlDir,
      environment: 'production',
      processEnv: {},
    });
    expect(tomlResolved.config.server.port).toBe(9090);
  });

  it('loads docker-style secrets and *_FILE variables', async () => {
    const cwd = await makeTempProject({
      'config/default.json': sampleDefault,
      'secrets/apiKey': 'from-secret-dir\n',
    });
    const secretFile = path.join(cwd, 'jwt.txt');
    await writeFile(secretFile, 'from-file-var\n', 'utf8');
    const resolved = await loadConfig({
      cwd,
      environment: 'development',
      processEnv: { APP_SECRETS__JWT_SECRET_FILE: secretFile },
    });
    expect(resolved.config.secrets.apiKey).toBe('from-secret-dir');
    expect(resolved.config.secrets.jwtSecret).toBe('from-file-var');
  });

  it('fails with located errors for invalid values', async () => {
    const cwd = await makeTempProject({
      'config/default.json': sampleDefault,
      'config/development.json': JSON.stringify({ server: { port: 70000 } }),
    });
    await expect(
      loadConfig({ cwd, environment: 'development', processEnv: {} }),
    ).rejects.toBeInstanceOf(ConfigError);

    try {
      await loadConfig({ cwd, environment: 'development', processEnv: {} });
    } catch (error) {
      expect(error).toBeInstanceOf(ConfigError);
      expect((error as ConfigError).message).toContain('server.port');
    }
  });

  it('rejects unknown environments and duplicate formats', async () => {
    const cwd = await makeTempProject({
      'config/default.json': sampleDefault,
      'config/default.yaml': 'server:\n  port: 1\n',
    });
    await expect(loadConfig({ cwd, environment: 'development', processEnv: {} })).rejects.toThrow(
      /Multiple config files/,
    );
    await expect(loadConfig({ cwd, environment: 'qa', processEnv: {} })).rejects.toThrow(
      /Unknown environment/,
    );
  });

  it('does not treat APP_ENV as a config key', async () => {
    const cwd = await makeTempProject({
      'config/default.json': sampleDefault,
    });
    const resolved = await loadConfig({
      cwd,
      processEnv: { APP_ENV: 'development' },
    });
    expect(resolved.environment).toBe('development');
    expect(resolved.warnings.join(' ')).not.toContain('"env"');
    expect((resolved.raw as { env?: unknown }).env).toBeUndefined();
  });

  it('resolves environment from APP_ENV and NODE_ENV', async () => {
    const cwd = await makeTempProject({
      'config/default.json': sampleDefault,
      'config/staging.json': JSON.stringify({ server: { port: 8080 } }),
    });
    const fromApp = await loadConfig({ cwd, processEnv: { APP_ENV: 'staging' } });
    expect(fromApp.environment).toBe('staging');
    const fromNode = await loadConfig({ cwd, processEnv: { NODE_ENV: 'staging' } });
    expect(fromNode.environment).toBe('staging');
  });
});

describe('local overlay', () => {
  it('applies config/local.json after the environment file', async () => {
    const cwd = await makeTempProject({
      'config/default.json': sampleDefault,
      'config/development.json': JSON.stringify({ server: { port: 3100 } }),
      'config/local.json': JSON.stringify({ server: { port: 3999 } }),
    });
    const resolved = await loadConfig({ cwd, environment: 'development', processEnv: {} });
    expect(resolved.config.server.port).toBe(3999);
  });
});

void mkdir;
