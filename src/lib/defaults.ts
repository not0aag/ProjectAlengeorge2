import { defaultConfig } from './schema.js';
import type { ConfigObject } from './types.js';

export function builtinDefaults(): ConfigObject {
  return structuredClone(defaultConfig) as unknown as ConfigObject;
}
