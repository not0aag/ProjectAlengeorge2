import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { makeTempProject, sampleDefault } from '../helpers.js';
import { watchConfig } from '../../src/lib/watch.js';

describe('watchConfig', () => {
  it('reloads and revalidates after a config file changes', async () => {
    const cwd = await makeTempProject({
      'config/default.json': sampleDefault,
      'config/development.json': JSON.stringify({ server: { port: 3000 } }),
    });

    const events: Array<{ type: string; port?: number; message?: string }> = [];
    const handle = await watchConfig(
      { cwd, environment: 'development', processEnv: {} },
      (event) => {
        events.push({
          type: event.type,
          port:
            event.result?.config && typeof event.result.config === 'object'
              ? (event.result.config as { server: { port: number } }).server.port
              : undefined,
          message: event.error?.message,
        });
      },
      20,
    );

    await writeFile(
      path.join(cwd, 'config/development.json'),
      JSON.stringify({ server: { port: 4555 } }),
      'utf8',
    );

    await waitFor(() => events.some((event) => event.port === 4555), 2000);
    await handle.close();
    expect(events.some((event) => event.port === 4555)).toBe(true);
  });
});

async function waitFor(predicate: () => boolean, timeoutMs: number): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (predicate()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}
