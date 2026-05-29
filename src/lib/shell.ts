// Run a shell command in a working directory and capture its output.
//
// v1 is capture-only (non-interactive): we spawn the command, collect
// stdout+stderr, and return the combined output + exit code. Interactive
// programs (vim, top, ...) are not supported in this mode — that would require
// pausing Ink and handing over the TTY.
import { spawn } from 'node:child_process';

const MAX_OUTPUT_LINES = 5000;

export interface CommandResult {
  output: string[]; // combined stdout+stderr, split into lines (bounded)
  exitCode: number | null;
  truncated: boolean;
}

export function runCommand(command: string, cwd: string): Promise<CommandResult> {
  return new Promise((resolve) => {
    let buffer = '';
    let truncated = false;

    const append = (chunk: Buffer) => {
      buffer += chunk.toString();
      // Bound memory: keep only the tail once we exceed the cap generously.
      if (buffer.length > MAX_OUTPUT_LINES * 200) {
        buffer = buffer.slice(-MAX_OUTPUT_LINES * 100);
        truncated = true;
      }
    };

    const child = spawn(command, {
      cwd,
      shell: true,
      env: process.env,
    });

    child.stdout.on('data', append);
    child.stderr.on('data', append);

    const finish = (exitCode: number | null) => {
      let lines = buffer.split('\n');
      // Drop a single trailing empty line from the final newline.
      if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
      if (lines.length > MAX_OUTPUT_LINES) {
        lines = lines.slice(-MAX_OUTPUT_LINES);
        truncated = true;
      }
      resolve({ output: lines, exitCode, truncated });
    };

    child.on('close', (code) => finish(code));
    child.on('error', (err) => {
      buffer += `\n<failed to run command: ${err.message}>`;
      finish(null);
    });
  });
}
