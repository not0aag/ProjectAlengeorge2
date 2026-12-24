import { describe, expect, it } from 'vitest';
import { mergeLayer, seedSources } from '../../src/lib/merge.js';
import {
  clone,
  collectPaths,
  deletePath,
  flatten,
  getPath,
  setPath,
  snakeToCamel,
} from '../../src/lib/paths.js';

describe('paths', () => {
  it('gets, sets, and deletes nested values', () => {
    const target: Record<string, unknown> = { server: { port: 3000 } };
    expect(getPath(target, 'server.port')).toBe(3000);
    setPath(target, 'server.host', 'localhost');
    expect(getPath(target, 'server.host')).toBe('localhost');
    deletePath(target, 'server.port');
    expect(getPath(target, 'server.port')).toBeUndefined();
    expect(getPath(target, 'missing.key')).toBeUndefined();
  });

  it('flattens nested objects and converts snake case', () => {
    expect(flatten({ server: { port: 3000 }, flags: [1] })).toEqual({
      'server.port': 3000,
      flags: [1],
    });
    expect(collectPaths({ a: { b: 1 } })).toEqual(['a.b']);
    expect(snakeToCamel('POOL_SIZE')).toBe('poolSize');
    expect(clone({ a: 1 })).toEqual({ a: 1 });
  });
});

describe('mergeLayer', () => {
  it('lets later layers override nested keys and tracks sources', () => {
    const target: Record<string, unknown> = {};
    const sources = {};
    mergeLayer(target, { server: { port: 3000, host: 'a' } }, sources, {
      layer: 'default',
      origin: 'defaults',
    });
    seedSources(target as { server: { port: number } }, sources, {
      layer: 'default',
      origin: 'defaults',
    });
    mergeLayer(target, { server: { port: 4000 } }, sources, {
      layer: 'file',
      origin: 'config/development.json',
    });
    expect(target).toEqual({ server: { port: 4000, host: 'a' } });
    expect(sources).toMatchObject({
      'server.port': { origin: 'config/development.json' },
    });
  });

  it('replaces objects when a later layer provides a scalar', () => {
    const target: Record<string, unknown> = { server: { port: 3000 } };
    const sources: Record<string, { layer: 'default' | 'cli'; origin: string }> = {
      'server.port': { layer: 'default', origin: 'defaults' },
    };
    mergeLayer(target, { server: 'disabled' } as never, sources, {
      layer: 'cli',
      origin: 'cli',
    });
    expect(target.server).toBe('disabled');
    expect(sources['server.port']).toBeUndefined();
    expect(sources.server).toEqual({ layer: 'cli', origin: 'cli' });
  });
});
