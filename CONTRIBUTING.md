# Contributing

Thanks for helping improve ConfigForge.

## Setup

```bash
nvm use
npm ci
```

## Workflow

1. Create a branch from `main`.
2. Make a focused change with tests.
3. Run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build`.
4. Open a pull request that explains the change and any config precedence impact.

## Guidelines

- Keep secrets out of git. Use `.env.example` with placeholders only.
- Prefer additive config keys and document them in `docs/configuration.md`.
- CLI output must stay redacted by default.
- Do not rewrite history or delete the `staging` branch.
