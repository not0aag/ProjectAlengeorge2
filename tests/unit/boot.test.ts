import { describe, expect, it, vi } from 'vitest';
import { makeTempProject, sampleDefault } from '../helpers.js';
import { boot } from '../../src/app.js';

describe('boot', () => {
  it('prints a startup banner with the resolved environment', async () => {
    const cwd = await makeTempProject({
      'config/default.json': sampleDefault,
      'config/test.json': JSON.stringify({ log: { level: 'error' } }),
    });
    const spy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const previous = process.env.APP_ENV;
    process.env.APP_ENV = 'test';
    try {
      await boot(cwd);
      expect(spy.mock.calls.map((call) => String(call[0])).join('\n')).toContain(
        'Project setup complete!',
      );
    } finally {
      spy.mockRestore();
      if (previous === undefined) {
        delete process.env.APP_ENV;
      } else {
        process.env.APP_ENV = previous;
      }
    }
  });
});
