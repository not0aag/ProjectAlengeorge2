import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathExists } from './discover.js';
import { defaultConfig } from './schema.js';

export interface InitOptions {
  cwd?: string;
  force?: boolean;
}

export interface InitResult {
  created: string[];
  skipped: string[];
}

const ENV_FILES: Record<string, unknown> = {
  development: {
    app: { environment: 'development' },
    server: { port: 3000 },
    log: { level: 'debug', pretty: true },
    features: { hotReload: true },
  },
  test: {
    app: { environment: 'test' },
    server: { port: 3001 },
    log: { level: 'error', pretty: false },
    features: { hotReload: false, metrics: false },
  },
  staging: {
    app: { environment: 'staging' },
    server: { host: '0.0.0.0', port: 8080 },
    log: { level: 'info', pretty: false },
    features: { metrics: true },
  },
  production: {
    app: { environment: 'production' },
    server: { host: '0.0.0.0', port: 8080 },
    log: { level: 'warn', pretty: false },
    features: { hotReload: false, metrics: true },
    database: { poolSize: 20 },
  },
};

export async function initProject(options: InitOptions = {}): Promise<InitResult> {
  const cwd = path.resolve(options.cwd ?? process.cwd());
  const configDir = path.join(cwd, 'config');
  await mkdir(configDir, { recursive: true });

  const created: string[] = [];
  const skipped: string[] = [];

  await writeIfNeeded(
    path.join(configDir, 'default.json'),
    `${JSON.stringify(defaultConfig, null, 2)}\n`,
    options.force === true,
    created,
    skipped,
  );

  for (const [environment, data] of Object.entries(ENV_FILES)) {
    await writeIfNeeded(
      path.join(configDir, `${environment}.json`),
      `${JSON.stringify(data, null, 2)}\n`,
      options.force === true,
      created,
      skipped,
    );
  }

  await writeIfNeeded(
    path.join(cwd, '.env.example'),
    exampleEnv(),
    options.force === true,
    created,
    skipped,
  );

  return { created, skipped };
}

async function writeIfNeeded(
  filePath: string,
  contents: string,
  force: boolean,
  created: string[],
  skipped: string[],
): Promise<void> {
  if (!force && (await pathExists(filePath))) {
    skipped.push(filePath);
    return;
  }
  await writeFile(filePath, contents, 'utf8');
  created.push(filePath);
}

function exampleEnv(): string {
  return `# Copy to .env and fill in local values. Never commit real secrets.
APP_ENV=development
APP_SERVER__PORT=3000
APP_LOG__LEVEL=debug
APP_DATABASE__URL=postgres://localhost:5432/app
APP_DATABASE__PASSWORD=replace-me
APP_SECRETS__API_KEY=replace-me
APP_SECRETS__JWT_SECRET=replace-me
`;
}
