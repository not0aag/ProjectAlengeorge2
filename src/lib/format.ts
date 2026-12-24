import pc from 'picocolors';
import { flatten } from './paths.js';
import { redactConfig, redactValue } from './redact.js';
import type { DoctorReport, ResolvedConfig, SourceRef } from './types.js';

export function colorEnabled(stream: NodeJS.WriteStream = process.stdout): boolean {
  if (process.env.NO_COLOR !== undefined) {
    return false;
  }
  if (process.env.FORCE_COLOR !== undefined) {
    return true;
  }
  return Boolean(stream.isTTY);
}

export function formatPrint(
  resolved: ResolvedConfig,
  options: { sources?: boolean; redact?: boolean; color?: boolean } = {},
): string {
  const redact = options.redact !== false;
  const showSources = options.sources !== false;
  const color = options.color ?? false;
  const paint = color ? pc : identityColors;
  const config = redact ? redactConfig(resolved.config) : resolved.config;
  const lines = [
    paint.bold(`ConfigForge  ${resolved.environment}`),
    paint.dim(`cwd  ${resolved.cwd}`),
    '',
  ];

  const flat = flatten(config);
  const width = Math.max(...Object.keys(flat).map((key) => key.length), 8);

  for (const [key, value] of Object.entries(flat)) {
    const source = resolved.sources[key];
    const rendered = formatScalar(redact ? redactValue(key, value) : value);
    const sourceText = showSources && source ? `  ${paint.dim(formatSource(source))}` : '';
    lines.push(`${paint.cyan(key.padEnd(width))}  ${rendered}${sourceText}`);
  }

  if (resolved.warnings.length > 0) {
    lines.push('');
    for (const warning of resolved.warnings) {
      lines.push(paint.yellow(`warning  ${warning}`));
    }
  }

  return lines.join('\n');
}

export function formatDoctor(report: DoctorReport, color = false): string {
  const paint = color ? pc : identityColors;
  const lines = [paint.bold('ConfigForge doctor'), ''];
  for (const check of report.checks) {
    const icon =
      check.status === 'pass'
        ? paint.green('✔')
        : check.status === 'warn'
          ? paint.yellow('!')
          : paint.red('✖');
    lines.push(`${icon} ${check.title}`);
    lines.push(`    ${check.detail}`);
  }
  lines.push('');
  lines.push(
    report.ok
      ? paint.green('Doctor found no blocking issues.')
      : paint.red('Doctor found blocking issues.'),
  );
  return lines.join('\n');
}

export function formatBanner(resolved: ResolvedConfig, version: string): string {
  const config = resolved.config as {
    app: { name: string; environment: string };
    server: { host: string; port: number };
    log: { level: string };
  };
  return [
    `${config.app.name}  v${version}`,
    `environment  ${resolved.environment}`,
    `listen       ${config.server.host}:${config.server.port}`,
    `log level    ${config.log.level}`,
    'Project setup complete!',
  ].join('\n');
}

function formatSource(source: SourceRef): string {
  if (source.line !== undefined) {
    return `(${source.layer} ${source.origin}:${source.line})`;
  }
  return `(${source.layer} ${source.origin})`;
}

function formatScalar(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  return JSON.stringify(value);
}

const identityColors = {
  bold: (value: string) => value,
  dim: (value: string) => value,
  cyan: (value: string) => value,
  yellow: (value: string) => value,
  green: (value: string) => value,
  red: (value: string) => value,
};
