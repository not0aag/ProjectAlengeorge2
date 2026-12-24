import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { makeTempProject, sampleDefault } from '../helpers.js';
import { loadConfig } from '../../src/lib/load.js';

describe('precedence properties', () => {
  it('always prefers CLI over env over files', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 2000, max: 3000 }),
        fc.integer({ min: 3001, max: 4000 }),
        fc.integer({ min: 4001, max: 5000 }),
        async (filePort, envPort, cliPort) => {
          const cwd = await makeTempProject({
            'config/default.json': sampleDefault,
            'config/development.json': JSON.stringify({ server: { port: filePort } }),
          });
          const resolved = await loadConfig({
            cwd,
            environment: 'development',
            processEnv: { APP_SERVER__PORT: String(envPort) },
            overrides: { server: { port: cliPort } },
          });
          expect(resolved.config.server.port).toBe(cliPort);
        },
      ),
      { numRuns: 15 },
    );
  });
});
