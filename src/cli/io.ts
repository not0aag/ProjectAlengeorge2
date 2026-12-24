export interface CliIo {
  stdout: { write: (chunk: string) => void };
  stderr: { write: (chunk: string) => void };
  cwd: string;
  env: NodeJS.ProcessEnv;
  color: boolean;
}

export function createProcessIo(): CliIo {
  return {
    stdout: process.stdout,
    stderr: process.stderr,
    cwd: process.cwd(),
    env: process.env,
    color: Boolean(process.stdout.isTTY) && process.env.NO_COLOR === undefined,
  };
}

export function createMemoryIo(
  cwd: string,
  env: NodeJS.ProcessEnv = {},
): CliIo & {
  stdoutText: () => string;
  stderrText: () => string;
} {
  let out = '';
  let err = '';
  return {
    stdout: {
      write(chunk: string) {
        out += chunk;
      },
    },
    stderr: {
      write(chunk: string) {
        err += chunk;
      },
    },
    cwd,
    env,
    color: false,
    stdoutText: () => out,
    stderrText: () => err,
  };
}
