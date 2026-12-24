import { clone, flatten, isPlainObject } from './paths.js';
import type { ConfigObject, SourceRef } from './types.js';

export function mergeLayer(
  target: ConfigObject,
  overlay: ConfigObject,
  sources: Record<string, SourceRef>,
  source: SourceRef,
): ConfigObject {
  mergeInto(target, overlay, sources, source, '');
  return target;
}

function mergeInto(
  target: ConfigObject,
  overlay: ConfigObject,
  sources: Record<string, SourceRef>,
  source: SourceRef,
  prefix: string,
): void {
  for (const [key, value] of Object.entries(overlay)) {
    const path = prefix ? `${prefix}.${key}` : key;
    const existing = target[key];

    if (isPlainObject(value) && isPlainObject(existing)) {
      mergeInto(existing, value, sources, source, path);
      continue;
    }

    if (isPlainObject(value)) {
      const next: ConfigObject = {};
      target[key] = next;
      clearSources(sources, path);
      mergeInto(next, value, sources, source, path);
      continue;
    }

    target[key] = clone(value);
    clearSources(sources, path);
    assignLeafSources(sources, path, value, source);
  }
}

function assignLeafSources(
  sources: Record<string, SourceRef>,
  path: string,
  value: unknown,
  source: SourceRef,
): void {
  if (isPlainObject(value)) {
    const nested = flatten(value, path);
    for (const nestedPath of Object.keys(nested)) {
      sources[nestedPath] = source;
    }
    if (Object.keys(nested).length === 0) {
      sources[path] = source;
    }
    return;
  }
  sources[path] = source;
}

function clearSources(sources: Record<string, SourceRef>, path: string): void {
  for (const key of Object.keys(sources)) {
    if (key === path || key.startsWith(`${path}.`)) {
      delete sources[key];
    }
  }
}

export function seedSources(
  value: ConfigObject,
  sources: Record<string, SourceRef>,
  source: SourceRef,
): void {
  for (const path of Object.keys(flatten(value))) {
    sources[path] = source;
  }
}
