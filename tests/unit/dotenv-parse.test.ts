import { describe, expect, it } from 'vitest';
import { makeTempProject } from '../helpers.js';
import { dotenvToConfig, envKeyToPath, parseDotenv } from '../../src/lib/dotenv.js';
import { parseConfigFile, positionToLine } from '../../src/lib/parse.js';
import { ConfigError } from '../../src/lib/errors.js';
import path from 'node:path';

describe('dotenv', () => {
  it('parses comments, quotes, and export prefixes', () => {
    const entries = parseDotenv(`
# comment
export APP_SERVER__PORT=3000
APP_NAME="demo app"
APP_FLAG='yes'
EMPTY=
`);
    expect(entries.map((entry) => [entry.key, entry.value])).toEqual([
      ['APP_SERVER__PORT', '3000'],
      ['APP_NAME', 'demo app'],
      ['APP_FLAG', 'yes'],
      ['EMPTY', ''],
    ]);
  });

  it('maps prefixed keys onto nested camelCase paths', () => {
    expect(envKeyToPath('APP_DATABASE__POOL_SIZE', 'APP_')).toBe('database.poolSize');
    const { config } = dotenvToConfig(
      [{ key: 'APP_SERVER__PORT', value: '4000', line: 2 }],
      'APP_',
    );
    expect(config).toEqual({ server: { port: 4000 } });
  });

  it('rejects malformed assignments', () => {
    expect(() => parseDotenv('NOT_A_PAIR')).toThrow(ConfigError);
    expect(() => parseDotenv('APP_NAME="unterminated')).toThrow(ConfigError);
  });
});

describe('parseConfigFile', () => {
  it('parses JSON, YAML, and TOML objects', async () => {
    const dir = await makeTempProject({
      'config/default.json': '{"server":{"port":3000}}',
      'config/staging.yaml': 'server:\n  port: 8080\n',
      'config/production.toml': '[server]\nport = 9090\n',
    });
    const json = await parseConfigFile(path.join(dir, 'config/default.json'));
    const yaml = await parseConfigFile(path.join(dir, 'config/staging.yaml'));
    const toml = await parseConfigFile(path.join(dir, 'config/production.toml'));
    expect(json.data).toEqual({ server: { port: 3000 } });
    expect(yaml.data).toEqual({ server: { port: 8080 } });
    expect(toml.data).toEqual({ server: { port: 9090 } });
    expect(json.locate('server.port').line).toBe(1);
  });

  it('reports line numbers for malformed files', async () => {
    const dir = await makeTempProject({
      'config/default.json': '{\n  "server": {\n    "port": \n  }\n}\n',
      'config/bad.yaml': 'server:\n  port: [1,\n',
      'config/bad.toml': '[server\nport = 1\n',
    });
    await expect(parseConfigFile(path.join(dir, 'config/default.json'))).rejects.toBeInstanceOf(
      ConfigError,
    );
    await expect(parseConfigFile(path.join(dir, 'config/bad.yaml'))).rejects.toBeInstanceOf(
      ConfigError,
    );
    await expect(parseConfigFile(path.join(dir, 'config/bad.toml'))).rejects.toBeInstanceOf(
      ConfigError,
    );
    expect(positionToLine('a\nb\nc', 3).line).toBe(2);
  });
});
