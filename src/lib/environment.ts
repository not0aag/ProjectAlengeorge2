import { ENVIRONMENTS, type Environment } from './types.js';
import { UsageError } from './errors.js';

export function isEnvironment(value: string): value is Environment {
  return (ENVIRONMENTS as readonly string[]).includes(value);
}

export function resolveEnvironment(
  explicit: string | undefined,
  processEnv: NodeJS.ProcessEnv,
  warnings: string[],
): Environment {
  if (explicit) {
    if (!isEnvironment(explicit)) {
      throw new UsageError(
        `Unknown environment "${explicit}". Expected one of: ${ENVIRONMENTS.join(', ')}`,
      );
    }
    return explicit;
  }

  const fromApp = processEnv.APP_ENV ?? processEnv.CONFIGFORGE_ENV;
  if (fromApp) {
    if (!isEnvironment(fromApp)) {
      throw new UsageError(
        `Unknown environment "${fromApp}" from APP_ENV. Expected one of: ${ENVIRONMENTS.join(', ')}`,
      );
    }
    return fromApp;
  }

  const nodeEnv = processEnv.NODE_ENV;
  if (nodeEnv && isEnvironment(nodeEnv)) {
    return nodeEnv;
  }
  if (nodeEnv && nodeEnv !== 'development') {
    warnings.push(
      `NODE_ENV="${nodeEnv}" is not a ConfigForge environment; falling back to development.`,
    );
  }
  return 'development';
}
