# ConfigForge

[![CI](https://github.com/not0aag/ProjectAlengeorge2/actions/workflows/ci.yml/badge.svg)](https://github.com/not0aag/ProjectAlengeorge2/actions/workflows/ci.yml)
![Node](https://img.shields.io/badge/node-%3E%3D20-3c873a)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6)
![License](https://img.shields.io/badge/license-MIT-blue)

Layered configuration toolkit and CLI for **ProjectAlengeorge2**. ConfigForge loads defaults, files, environment variables, and flags; validates them with Zod; redacts secrets; and supports `development`, `test`, `staging`, and `production`.

This repository started as part B of a Software Process Management project. The original `src/index.js` and `config.md` files had been committed as JSON-escaped strings and could not run. Those files are repaired, and the project now ships a typed config engine around the original entry-point theme.

## Quick start

```bash
npm ci
npm run build
npm start
npx project-config print --env development
```

`npm start` boots with the resolved config and prints:

```
ProjectAlengeorge2  v1.0.0
environment  development
listen       127.0.0.1:3000
log level    debug
Project setup complete!
```

## Precedence

Later layers override earlier ones.

```mermaid
flowchart LR
  defaults[defaults] --> files[config files and .env] --> env[environment variables] --> cli[CLI flags]
```

Full order:

1. Built-in defaults
2. `config/default.*`
3. `.env`
4. `config/<environment>.*`
5. `.env.<environment>` and `.env.local`
6. `config/local.*`
7. `secrets/` and `*_FILE` variables
8. Process environment (`APP_` prefix, `__` nesting)
9. CLI `--set` flags

See [docs/configuration.md](docs/configuration.md) for file formats, secret loading, and validation errors.

## CLI

```bash
npx project-config init
npx project-config validate --env staging
npx project-config print --env production
npx project-config diff development production
npx project-config doctor
npx project-config schema --markdown
```

| Command    | Purpose                                             |
| ---------- | --------------------------------------------------- |
| `init`     | Scaffold config files and `.env.example`            |
| `validate` | Load and schema-check an environment                |
| `print`    | Show resolved values, sources, and redacted secrets |
| `diff`     | Compare two environments                            |
| `doctor`   | Check project health and secret hygiene             |
| `schema`   | Export JSON Schema or Markdown docs                 |

Complete flag documentation lives in [docs/cli.md](docs/cli.md).

## Library

```ts
import { loadConfig, watchConfig } from './dist/lib/index.js';

const resolved = await loadConfig({ environment: 'staging' });
console.log(resolved.config.server.port);

const watcher = await watchConfig({}, (event) => {
  if (event.type === 'change') {
    console.log('config reloaded', event.result?.config.server.port);
  }
});
```

## Scripts

| Script              | Description                             |
| ------------------- | --------------------------------------- |
| `npm run dev`       | Run the TypeScript entry point with tsx |
| `npm run build`     | Compile to `dist/`                      |
| `npm start`         | Boot the compiled app                   |
| `npm test`          | Run Vitest with coverage                |
| `npm run lint`      | ESLint and Prettier                     |
| `npm run typecheck` | Strict TypeScript checks                |

## Repair notes

- `src/index.js` is valid JavaScript again and keeps the original comment and `Project setup complete!` log.
- `config.md` is readable Markdown and points at the full guide.
- The TypeScript successor entry point is `src/index.ts`.

## License

MIT. See [LICENSE](LICENSE).
