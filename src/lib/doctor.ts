import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { findConfigFile, listConfigFiles, pathExists } from './discover.js';
import { ENVIRONMENTS, type DoctorCheck, type DoctorReport, type LoadOptions } from './types.js';
import { loadConfig } from './load.js';
import { flatten } from './paths.js';
import { looksLikeCommittedSecret } from './redact.js';
import { parseConfigFile } from './parse.js';

const execFileAsync = promisify(execFile);

export async function runDoctor(options: LoadOptions = {}): Promise<DoctorReport> {
  const cwd = path.resolve(options.cwd ?? process.cwd());
  const configDir = path.resolve(cwd, options.configDir ?? 'config');
  const checks: DoctorCheck[] = [];

  checks.push(checkNodeVersion());
  checks.push(await checkPackageJson(cwd));
  checks.push(await checkConfigDir(configDir));
  checks.push(await checkDefaultConfig(configDir));
  checks.push(await checkDuplicateFormats(configDir));
  checks.push(await checkEnvExample(cwd));
  checks.push(await checkDotenvIgnored(cwd));
  checks.push(...(await checkCommittedSecrets(cwd, configDir)));
  checks.push(...(await checkEnvironments(cwd, options)));

  return {
    ok: checks.every((check) => check.status !== 'fail'),
    checks,
  };
}

function checkNodeVersion(): DoctorCheck {
  const major = Number(process.versions.node.split('.')[0]);
  if (major >= 20) {
    return {
      id: 'node',
      title: 'Node.js version',
      status: 'pass',
      detail: `Running Node.js ${process.versions.node}`,
    };
  }
  return {
    id: 'node',
    title: 'Node.js version',
    status: 'fail',
    detail: `Node.js 20+ is required, found ${process.versions.node}`,
  };
}

async function checkPackageJson(cwd: string): Promise<DoctorCheck> {
  const filePath = path.join(cwd, 'package.json');
  if (await pathExists(filePath)) {
    return {
      id: 'package',
      title: 'package.json',
      status: 'pass',
      detail: 'package.json is present',
    };
  }
  return {
    id: 'package',
    title: 'package.json',
    status: 'warn',
    detail: 'No package.json found in the working directory',
  };
}

async function checkConfigDir(configDir: string): Promise<DoctorCheck> {
  if (await pathExists(configDir)) {
    return {
      id: 'config-dir',
      title: 'Config directory',
      status: 'pass',
      detail: `${configDir} exists`,
    };
  }
  return {
    id: 'config-dir',
    title: 'Config directory',
    status: 'fail',
    detail: `Missing ${configDir}. Run project-config init to scaffold it.`,
  };
}

async function checkDefaultConfig(configDir: string): Promise<DoctorCheck> {
  try {
    const file = await findConfigFile(configDir, 'default');
    if (file) {
      return {
        id: 'default-config',
        title: 'Default config',
        status: 'pass',
        detail: `Found ${path.basename(file)}`,
      };
    }
  } catch (error) {
    return {
      id: 'default-config',
      title: 'Default config',
      status: 'fail',
      detail: error instanceof Error ? error.message : String(error),
    };
  }
  return {
    id: 'default-config',
    title: 'Default config',
    status: 'warn',
    detail: 'No config/default.* file found; built-in defaults will be used',
  };
}

async function checkDuplicateFormats(configDir: string): Promise<DoctorCheck> {
  const files = await listConfigFiles(configDir);
  const stems = new Map<string, string[]>();
  for (const file of files) {
    const stem = path.basename(file).replace(/\.(json|ya?ml|toml)$/i, '');
    const list = stems.get(stem) ?? [];
    list.push(path.basename(file));
    stems.set(stem, list);
  }
  const duplicates = [...stems.entries()].filter(([, names]) => names.length > 1);
  if (duplicates.length === 0) {
    return {
      id: 'formats',
      title: 'Config formats',
      status: 'pass',
      detail: 'Each config stem uses a single file format',
    };
  }
  return {
    id: 'formats',
    title: 'Config formats',
    status: 'fail',
    detail: duplicates.map(([stem, names]) => `${stem}: ${names.join(', ')}`).join('; '),
  };
}

async function checkEnvExample(cwd: string): Promise<DoctorCheck> {
  if (await pathExists(path.join(cwd, '.env.example'))) {
    return {
      id: 'env-example',
      title: '.env.example',
      status: 'pass',
      detail: '.env.example documents required environment variables',
    };
  }
  return {
    id: 'env-example',
    title: '.env.example',
    status: 'warn',
    detail: 'Add a .env.example so teammates know which variables to set',
  };
}

async function checkDotenvIgnored(cwd: string): Promise<DoctorCheck> {
  const envPath = path.join(cwd, '.env');
  if (!(await pathExists(envPath))) {
    return {
      id: 'dotenv-ignore',
      title: 'Local .env',
      status: 'pass',
      detail: 'No local .env file is present',
    };
  }

  try {
    await execFileAsync('git', ['check-ignore', '-q', '.env'], { cwd });
    return {
      id: 'dotenv-ignore',
      title: 'Local .env',
      status: 'pass',
      detail: '.env exists and is ignored by git',
    };
  } catch {
    return {
      id: 'dotenv-ignore',
      title: 'Local .env',
      status: 'warn',
      detail: '.env exists; confirm it is listed in .gitignore and never committed',
    };
  }
}

async function checkCommittedSecrets(cwd: string, configDir: string): Promise<DoctorCheck[]> {
  const files = [...(await listConfigFiles(configDir)), path.join(cwd, '.env.example')];
  const findings: string[] = [];

  for (const file of files) {
    if (!(await pathExists(file))) {
      continue;
    }
    if (file.endsWith('.env.example')) {
      const contents = await readFile(file, 'utf8');
      if (
        /APP_.*(?:SECRET|PASSWORD|TOKEN|API_KEY)\s*=\s*(?!replace-me|changeme|$)\S{12,}/i.test(
          contents,
        )
      ) {
        findings.push(`${path.basename(file)} may contain a real secret`);
      }
      continue;
    }
    try {
      const parsed = await parseConfigFile(file);
      for (const [keyPath, value] of Object.entries(flatten(parsed.data))) {
        if (looksLikeCommittedSecret(keyPath, value)) {
          findings.push(`${path.basename(file)}:${keyPath}`);
        }
      }
    } catch {
      // Parse errors are reported by environment validation.
    }
  }

  if (findings.length === 0) {
    return [
      {
        id: 'secrets',
        title: 'Secret hygiene',
        status: 'pass',
        detail: 'No obvious committed secrets were found',
      },
    ];
  }

  return [
    {
      id: 'secrets',
      title: 'Secret hygiene',
      status: 'fail',
      detail: `Possible secrets: ${findings.join(', ')}`,
    },
  ];
}

async function checkEnvironments(cwd: string, options: LoadOptions): Promise<DoctorCheck[]> {
  const checks: DoctorCheck[] = [];
  for (const environment of ENVIRONMENTS) {
    try {
      const resolved = await loadConfig({
        ...options,
        cwd,
        environment,
        processEnv: { ...options.processEnv, NODE_ENV: environment, APP_ENV: environment },
      });
      checks.push({
        id: `env-${environment}`,
        title: `Validate ${environment}`,
        status: resolved.warnings.length > 0 ? 'warn' : 'pass',
        detail:
          resolved.warnings.length > 0
            ? resolved.warnings.join(' ')
            : `${environment} configuration is valid`,
      });
    } catch (error) {
      checks.push({
        id: `env-${environment}`,
        title: `Validate ${environment}`,
        status: 'fail',
        detail: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return checks;
}
