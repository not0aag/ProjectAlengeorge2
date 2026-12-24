import { coerceScalar } from './coerce.js';
import { UsageError } from './errors.js';
import { setPath } from './paths.js';
import type { ConfigObject } from './types.js';

export function parseSetFlags(pairs: string[]): ConfigObject {
  const overrides: ConfigObject = {};
  for (const pair of pairs) {
    const eq = pair.indexOf('=');
    if (eq <= 0) {
      throw new UsageError(
        `Invalid --set value "${pair}". Use key=value, for example server.port=4000`,
      );
    }
    const key = pair.slice(0, eq).trim();
    const value = pair.slice(eq + 1);
    if (!/^[A-Za-z_][A-Za-z0-9_.]*$/.test(key)) {
      throw new UsageError(`Invalid --set key "${key}"`);
    }
    setPath(overrides, key, coerceScalar(value));
  }
  return overrides;
}
