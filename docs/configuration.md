# Configuration guide

ConfigForge resolves application settings from several layers. Later layers win.

```mermaid
flowchart TD
  defaults[Built-in defaults]
  defaultFile["config/default.*"]
  dotenv[".env files"]
  envFile["config/&lt;environment&gt;.*"]
  localFile["config/local.*"]
  secrets["secrets/ and *_FILE"]
  processEnv[Process environment]
  cli[CLI --set flags]
  defaults --> defaultFile --> dotenv --> envFile --> localFile --> secrets --> processEnv --> cli
```

## Environments

Supported environments: `development`, `test`, `staging`, `production`.

Resolution order:

1. `--env`
2. `APP_ENV` or `CONFIGFORGE_ENV`
3. `NODE_ENV` when it matches a supported environment
4. `development`

## Files

Place one format per stem in `config/`:

- `config/default.json` (or `.yaml` / `.yml` / `.toml`)
- `config/development.json`
- `config/test.json`
- `config/staging.json`
- `config/production.json`
- `config/local.json` for machine-specific overrides (gitignored)

`.env`, `.env.<environment>`, and `.env.local` are parsed as `APP_` variables.

## Environment variables

Use the `APP_` prefix. Nested keys use `__`. Snake case becomes camelCase:

| Variable                  | Config path         |
| ------------------------- | ------------------- |
| `APP_SERVER__PORT`        | `server.port`       |
| `APP_DATABASE__POOL_SIZE` | `database.poolSize` |
| `APP_SECRETS__API_KEY`    | `secrets.apiKey`    |

Docker-style secrets are also supported:

- Files in `secrets/` named after the key (`apiKey`, `APP_SECRETS__API_KEY`)
- `APP_SECRETS__API_KEY_FILE=/run/secrets/api_key`

## CLI overrides

```bash
project-config print --env staging --set server.port=9000 --set log.level=debug
```

## Secrets

Keys that look like passwords, tokens, API keys, JWT secrets, or `database.url` are redacted in `print`, `diff`, and logs. Pass `--show-secrets` only in a trusted terminal.

Never commit `.env` or real secret values. Copy `.env.example` instead.

## Validation errors

Invalid values fail with a non-zero exit code and a located message:

```
Configuration is invalid (1 issue)

  ✖ server.port
      Too big: expected number to be <=65535
      at /app/config/development.json:8
```

## Watch mode

```ts
import { watchConfig } from 'configforge';

const handle = await watchConfig({ cwd: process.cwd() }, (event) => {
  if (event.type === 'change') {
    console.log('reloaded', event.result?.environment);
  }
});
```

The watcher reloads files, revalidates, and emits `change` or `error`.
