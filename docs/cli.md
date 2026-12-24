# CLI reference

The `project-config` binary is the ConfigForge command-line interface.

## Global options

| Option              | Description                                       |
| ------------------- | ------------------------------------------------- |
| `-C, --cwd <dir>`   | Working directory                                 |
| `-e, --env <name>`  | `development`, `test`, `staging`, or `production` |
| `--set <key=value>` | Override a resolved value; repeatable             |
| `--json`            | Machine-readable output                           |
| `-h, --help`        | Show help                                         |
| `-v, --version`     | Show version                                      |

## Commands

### `init`

Scaffold `config/*.json` and `.env.example`. Existing files are left alone unless `--force` is passed.

### `validate`

Load the selected environment and exit `0` when the schema accepts it.

### `print`

Print resolved keys, values, and sources. Secrets are redacted unless `--show-secrets` is set. Use `--no-sources` to hide origins.

### `diff <envA> <envB>`

Compare two environments after full resolution. Secret values are redacted.

### `doctor`

Check Node.js, config files, environment validity, and secret hygiene.

### `schema`

Print JSON Schema. Pass `--markdown` for a documentation table.

### `completions <shell>`

Print a completion script for `bash`, `zsh`, or `fish`.

## Exit codes

| Code | Meaning                                |
| ---- | -------------------------------------- |
| `0`  | Success                                |
| `1`  | Validation, doctor, or runtime failure |
| `2`  | Usage error                            |
