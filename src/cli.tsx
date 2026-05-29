#!/usr/bin/env node
// Entry point: resolve the start directory, enter the alternate screen,
// render the app, and restore the terminal on exit.
import React from 'react';
import { render } from 'ink';
import { resolve } from 'node:path';
import { statSync } from 'node:fs';
import { App } from './app.js';
import { enterAltScreen, leaveAltScreen } from './lib/altScreen.js';

function resolveStartDir(): string {
  const arg = process.argv[2];
  const candidate = arg ? resolve(arg) : process.cwd();
  try {
    const st = statSync(candidate);
    if (!st.isDirectory()) {
      process.stderr.write(`Not a directory: ${candidate}\n`);
      process.exit(1);
    }
  } catch {
    process.stderr.write(`No such directory: ${candidate}\n`);
    process.exit(1);
  }
  return candidate;
}

async function main(): Promise<void> {
  const startDir = resolveStartDir();

  enterAltScreen();

  const { waitUntilExit } = render(<App startDir={startDir} />, {
    exitOnCtrlC: false, // we handle quit ourselves to ensure cleanup
  });

  try {
    await waitUntilExit();
  } finally {
    leaveAltScreen();
  }
}

main().catch((err) => {
  leaveAltScreen();
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(1);
});
