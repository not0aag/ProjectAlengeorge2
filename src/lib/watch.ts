import { watch, type FSWatcher } from 'node:fs';
import path from 'node:path';
import { loadConfig } from './load.js';
import type { LoadOptions, ResolvedConfig, WatchHandle, WatchListener } from './types.js';

export async function watchConfig(
  options: LoadOptions,
  listener: WatchListener,
  debounceMs = 75,
): Promise<WatchHandle> {
  const cwd = path.resolve(options.cwd ?? process.cwd());
  const configDir = path.resolve(cwd, options.configDir ?? 'config');
  const watchers: FSWatcher[] = [];
  let timer: NodeJS.Timeout | undefined;
  let closed = false;
  let current: ResolvedConfig | undefined;

  const reload = async (files: string[]) => {
    if (closed) {
      return;
    }
    try {
      current = await loadConfig({ ...options, cwd });
      listener({ type: 'change', result: current, files });
    } catch (error) {
      listener({
        type: 'error',
        error: error instanceof Error ? error : new Error(String(error)),
        files,
      });
    }
  };

  const schedule = (file: string) => {
    if (timer) {
      clearTimeout(timer);
    }
    timer = setTimeout(() => {
      void reload([file]);
    }, debounceMs);
  };

  const attach = (target: string) => {
    try {
      const watcher = watch(target, { persistent: true }, (_event, filename) => {
        schedule(filename ? path.join(target, filename.toString()) : target);
      });
      watchers.push(watcher);
    } catch {
      // Directory may not exist yet; doctor/init can create it later.
    }
  };

  attach(cwd);
  attach(configDir);
  current = await loadConfig({ ...options, cwd });
  listener({ type: 'change', result: current, files: current.files });

  return {
    async close() {
      closed = true;
      if (timer) {
        clearTimeout(timer);
      }
      for (const watcher of watchers) {
        watcher.close();
      }
    },
  };
}
