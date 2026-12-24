import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Command } from 'commander';
import { generateCompletions } from '../lib/completions.js';
import { diffConfigs, formatDiff } from '../lib/diff.js';
import { exportJsonSchema, exportMarkdownDocs } from '../lib/docs.js';
import { runDoctor } from '../lib/doctor.js';
import { ConfigError, UsageError } from '../lib/errors.js';
import { parseSetFlags } from '../lib/flags.js';
import { colorEnabled, formatDoctor, formatPrint } from '../lib/format.js';
import { initProject } from '../lib/init.js';
import { loadConfig } from '../lib/load.js';
import { redactConfig } from '../lib/redact.js';
import { createProcessIo, type CliIo } from './io.js';

interface GlobalOptions {
  cwd?: string;
  env?: string;
  set?: string[];
  json?: boolean;
}

export async function runCli(argv: string[], io: CliIo = createProcessIo()): Promise<number> {
  const program = new Command();
  let exitCode = 0;

  program
    .name('project-config')
    .description('Layered configuration toolkit for ProjectAlengeorge2')
    .version(readVersion(), '-v, --version')
    .option('-C, --cwd <dir>', 'working directory', io.cwd)
    .option('-e, --env <name>', 'environment: development, test, staging, production')
    .option('--set <pair>', 'override a value, e.g. server.port=4000', collect, [])
    .option('--json', 'emit machine-readable JSON')
    .showHelpAfterError()
    .exitOverride()
    .configureOutput({
      writeOut: (str) => io.stdout.write(str),
      writeErr: (str) => io.stderr.write(str),
    });

  program
    .command('init')
    .description('Scaffold config files, environment overlays, and .env.example')
    .option('--force', 'overwrite existing files')
    .action(async (options: { force?: boolean }) => {
      const globals = program.opts<GlobalOptions>();
      const result = await initProject({
        cwd: globals.cwd ?? io.cwd,
        force: options.force === true,
      });
      if (globals.json) {
        writeJson(io, result);
        return;
      }
      if (result.created.length > 0) {
        io.stdout.write(`Created ${result.created.length} file(s):\n`);
        for (const file of result.created) {
          io.stdout.write(`  ${file}\n`);
        }
      }
      if (result.skipped.length > 0) {
        io.stdout.write(
          `Skipped ${result.skipped.length} existing file(s). Use --force to overwrite.\n`,
        );
      }
    });

  program
    .command('validate')
    .description('Load and validate configuration for the selected environment')
    .action(async () => {
      const resolved = await loadFromCli(program, io);
      if (program.opts<GlobalOptions>().json) {
        writeJson(io, { ok: true, environment: resolved.environment, warnings: resolved.warnings });
        return;
      }
      io.stdout.write(`Configuration is valid for ${resolved.environment}.\n`);
      for (const warning of resolved.warnings) {
        io.stderr.write(`warning: ${warning}\n`);
      }
    });

  program
    .command('print')
    .description('Print the resolved configuration with sources and redacted secrets')
    .option('--show-secrets', 'print secret values in plaintext')
    .option('--no-sources', 'hide the origin of each value')
    .action(async (options: { showSecrets?: boolean; sources?: boolean }) => {
      const resolved = await loadFromCli(program, io);
      const globals = program.opts<GlobalOptions>();
      if (globals.json) {
        const payload = options.showSecrets ? resolved.config : redactConfig(resolved.config);
        writeJson(io, {
          environment: resolved.environment,
          config: payload,
          sources: resolved.sources,
          warnings: resolved.warnings,
        });
        return;
      }
      io.stdout.write(
        `${formatPrint(resolved, {
          sources: options.sources !== false,
          redact: options.showSecrets !== true,
          color: io.color && colorEnabled(),
        })}\n`,
      );
    });

  program
    .command('diff')
    .description('Compare resolved configuration between two environments')
    .argument('<envA>', 'left environment')
    .argument('<envB>', 'right environment')
    .action(async (envA: string, envB: string) => {
      const globals = program.opts<GlobalOptions>();
      const cwd = globals.cwd ?? io.cwd;
      const overrides = parseSetFlags(globals.set ?? []);
      const left = await loadConfig({
        cwd,
        environment: envA,
        overrides,
        processEnv: io.env,
      });
      const right = await loadConfig({
        cwd,
        environment: envB,
        overrides,
        processEnv: io.env,
      });
      const entries = diffConfigs(left.config, right.config, { redact: true });
      if (globals.json) {
        writeJson(io, { left: envA, right: envB, diff: entries });
        return;
      }
      io.stdout.write(`${formatDiff(entries)}\n`);
    });

  program
    .command('doctor')
    .description('Check project health, config files, and secret hygiene')
    .action(async () => {
      const globals = program.opts<GlobalOptions>();
      const report = await runDoctor({
        cwd: globals.cwd ?? io.cwd,
        processEnv: io.env,
      });
      if (globals.json) {
        writeJson(io, report);
      } else {
        io.stdout.write(`${formatDoctor(report, io.color)}\n`);
      }
      if (!report.ok) {
        exitCode = 1;
      }
    });

  program
    .command('schema')
    .description('Export the configuration schema as JSON Schema or Markdown')
    .option('--markdown', 'export Markdown documentation instead of JSON Schema')
    .action((options: { markdown?: boolean }) => {
      if (options.markdown) {
        io.stdout.write(exportMarkdownDocs());
        return;
      }
      writeJson(io, exportJsonSchema());
    });

  program
    .command('completions')
    .description('Print shell completion script')
    .argument('<shell>', 'bash, zsh, or fish')
    .action((shell: string) => {
      try {
        io.stdout.write(generateCompletions(shell));
      } catch (error) {
        throw new UsageError(error instanceof Error ? error.message : String(error));
      }
    });

  try {
    await program.parseAsync(argv, { from: 'user' });
    return exitCode;
  } catch (error) {
    return handleCliError(error, io);
  }
}

async function loadFromCli(program: Command, io: CliIo) {
  const globals = program.opts<GlobalOptions>();
  return loadConfig({
    cwd: globals.cwd ?? io.cwd,
    environment: globals.env,
    overrides: parseSetFlags(globals.set ?? []),
    processEnv: io.env,
  });
}

function collect(value: string, previous: string[]): string[] {
  return [...previous, value];
}

function writeJson(io: CliIo, value: unknown): void {
  io.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
}

function handleCliError(error: unknown, io: CliIo): number {
  if (isCommanderExit(error)) {
    if (error.code === 'commander.helpDisplayed' || error.code === 'commander.version') {
      return 0;
    }
    io.stderr.write(`${error.message}\n`);
    return 2;
  }

  if (error instanceof UsageError) {
    io.stderr.write(`${error.message}\n`);
    return error.exitCode;
  }

  if (error instanceof ConfigError) {
    io.stderr.write(`${error.message}\n`);
    return error.exitCode;
  }

  const message = error instanceof Error ? error.message : String(error);
  io.stderr.write(`${message}\n`);
  return 1;
}

function isCommanderExit(error: unknown): error is { code: string; message: string } {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof (error as { code: unknown }).code === 'string' &&
    String((error as { code: string }).code).startsWith('commander.')
  );
}

function readVersion(): string {
  try {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const pkgPath = path.resolve(here, '../../package.json');
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) as { version?: string };
    return pkg.version ?? '1.0.0';
  } catch {
    return '1.0.0';
  }
}
