import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { boot } from './app.js';
import { ConfigError } from './lib/errors.js';

export { boot } from './app.js';

const isDirectRun =
  process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);

if (isDirectRun) {
  boot().catch((error: unknown) => {
    if (error instanceof ConfigError) {
      console.error(error.message);
      process.exitCode = error.exitCode;
      return;
    }
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
