export const ENVIRONMENTS = ['development', 'test', 'staging', 'production'] as const;

export type Environment = (typeof ENVIRONMENTS)[number];

export const LOG_LEVELS = ['debug', 'info', 'warn', 'error'] as const;

export type LogLevel = (typeof LOG_LEVELS)[number];

export type JsonPrimitive = string | number | boolean | null;

export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };

export type ConfigObject = { [key: string]: unknown };

export type SourceLayer = 'default' | 'file' | 'dotenv' | 'secret' | 'env' | 'cli';

export interface SourceRef {
  layer: SourceLayer;
  origin: string;
  line?: number;
  column?: number;
}

export interface LoadOptions {
  cwd?: string;
  environment?: string;
  envPrefix?: string;
  configDir?: string;
  secretsDir?: string;
  defaults?: ConfigObject;
  schema?: unknown;
  overrides?: ConfigObject;
  processEnv?: NodeJS.ProcessEnv;
  loadDotenv?: boolean;
  loadSecrets?: boolean;
}

export interface ResolvedConfig<T = ConfigObject> {
  config: T;
  environment: Environment;
  cwd: string;
  files: string[];
  sources: Record<string, SourceRef>;
  warnings: string[];
  raw: ConfigObject;
}

export interface ConfigIssue {
  path: string;
  message: string;
  origin?: string;
  line?: number;
  column?: number;
  layer?: SourceLayer;
}

export interface DiffEntry {
  path: string;
  kind: 'added' | 'removed' | 'changed';
  left?: unknown;
  right?: unknown;
}

export interface DoctorCheck {
  id: string;
  title: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
}

export interface DoctorReport {
  ok: boolean;
  checks: DoctorCheck[];
}

export interface WatchHandle {
  close: () => Promise<void>;
}

export type WatchListener = (event: {
  type: 'change' | 'error';
  result?: ResolvedConfig;
  error?: Error;
  files: string[];
}) => void;
