import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

export async function makeTempProject(files: Record<string, string> = {}): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'configforge-'));
  for (const [relative, contents] of Object.entries(files)) {
    const filePath = path.join(dir, relative);
    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(filePath, contents, 'utf8');
  }
  return dir;
}

export const sampleDefault = `{
  "app": { "name": "Demo", "environment": "development", "version": "1.0.0" },
  "server": { "host": "127.0.0.1", "port": 3000 },
  "log": { "level": "info", "pretty": true },
  "database": { "url": "postgres://localhost:5432/app", "poolSize": 10 },
  "features": { "hotReload": false, "metrics": false },
  "secrets": {}
}
`;
