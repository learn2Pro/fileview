// Headless smoke test: render the app to an in-memory stdout with a fake TTY
// stdin (the sandbox/CI has no pty). Optionally feeds a scripted key sequence,
// then prints the final rendered frame (escape codes stripped).
//
// Usage: tsx scripts/smoke.tsx [startDir] [keys]
//   keys is a comma-separated sequence of tokens:
//     down up left right enter tab esc  | a single literal char | 'ms:300' to wait
import React from 'react';
import { render } from 'ink';
import { EventEmitter } from 'node:events';
import { Writable } from 'node:stream';
import { App } from '../src/app.js';

// Ink v7 reads input via the `readable` event + `stdin.read()` loop, so we
// queue chunks and emit `readable` for each fed key.
class FakeStdin extends EventEmitter {
  isTTY = true;
  private queue: Buffer[] = [];
  setRawMode() {
    return this;
  }
  setEncoding() {
    return this;
  }
  resume() {
    return this;
  }
  pause() {
    return this;
  }
  ref() {}
  unref() {}
  read() {
    return this.queue.shift() ?? null;
  }
  feed(seq: string) {
    this.queue.push(Buffer.from(seq));
    this.emit('readable');
  }
}

const KEY: Record<string, string> = {
  down: '\x1b[B',
  up: '\x1b[A',
  left: '\x1b[D',
  right: '\x1b[C',
  enter: '\r',
  tab: '\t',
  esc: '\x1b',
  ctrls: '\x13',
  ctrla: '\x01',
  ctrle: '\x05',
  backspace: '\x7f',
  del: '\x1b[3~',
  space: ' ',
};

let lastFrame = '';
const stdout = new Writable({
  write(chunk, _enc, cb) {
    lastFrame += chunk.toString();
    cb();
  },
}) as unknown as NodeJS.WriteStream;
(stdout as unknown as { columns: number }).columns = 90;
(stdout as unknown as { rows: number }).rows = 24;

const stdin = new FakeStdin();
const startDir = process.argv[2] || process.cwd();
const keysArg = process.argv[3] || '';

const { unmount } = render(<App startDir={startDir} />, {
  stdout,
  stdin: stdin as unknown as NodeJS.ReadStream,
  exitOnCtrlC: false,
  patchConsole: false,
});

function strip(s: string): string {
  return s
    // eslint-disable-next-line no-control-regex
    .replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, '')
    .replace(/\x1b[()][AB0]/g, '');
}

async function run() {
  await delay(350); // initial mount + tree.init()
  if (keysArg) {
    for (const tok of keysArg.split(',')) {
      if (tok.startsWith('ms:')) {
        await delay(Number(tok.slice(3)));
        continue;
      }
      const seq = KEY[tok] ?? tok;
      stdin.feed(seq);
      await delay(120);
    }
  }
  await delay(150);
  unmount();
  process.stdout.write('=== FRAME START ===\n');
  process.stdout.write(strip(lastFrame).trimEnd() + '\n');
  process.stdout.write('=== FRAME END ===\n');
  process.exit(0);
}

function delay(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

void run();
