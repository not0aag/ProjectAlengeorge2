import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatBanner } from './lib/format.js';
import { loadConfig } from './lib/load.js';
import type { WatchHandle } from './lib/types.js';
import { watchConfig } from './lib/watch.js';

export async function boot(cwd = process.cwd()): Promise<WatchHandle | undefined> {
  const resolved = await loadConfig({ cwd });
  const version = readVersion();
  console.log(formatBanner(resolved, version));

  const hotReload = Boolean(
    resolved.config &&
    typeof resolved.config === 'object' &&
    'features' in resolved.config &&
    (resolved.config as { features?: { hotReload?: boolean } }).features?.hotReload,
  );

  if (!hotReload) {
    return undefined;
  }

  const handle = await watchConfig({ cwd }, (event) => {
    if (event.type === 'error') {
      console.error(event.error?.message ?? 'Configuration reload failed');
      return;
    }
    if (event.result) {
      console.log(`Configuration reloaded for ${event.result.environment}`);
    }
  });

  const shutdown = async () => {
    await handle.close();
  };
  process.on('SIGINT', () => {
    void shutdown();
  });
  process.on('SIGTERM', () => {
    void shutdown();
  });
  return handle;
}

function readVersion(): string {
  try {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const pkg = JSON.parse(readFileSync(path.resolve(here, '../package.json'), 'utf8')) as {
      version?: string;
    };
    return pkg.version ?? '1.0.0';
  } catch {
    return '1.0.0';
  }
}
