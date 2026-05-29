// Bottom status bar: current mode, open file + dirty marker, key hints.
import React from 'react';
import { Box, Text } from 'ink';
import type { Mode } from '../types.js';

interface Props {
  mode: Mode;
  cwd: string;
  openFilePath: string | null;
  dirty: boolean;
  message: string;
}

// Short contextual key hints per mode.
const HINTS: Record<Mode, string> = {
  NAV: '↑↓ move  ←→ collapse/expand  ⏎ open  e edit  / find  g grep  ! cmd  Tab pane  q quit',
  PREVIEW: '↑↓ scroll  e edit  / find  Tab pane  Esc back  q quit',
  EDIT: '⏎ newline  ^S save  Esc exit',
  FIND: 'type query  ⏎ search  Esc cancel',
  FIND_NAV: 'n next  N prev  Esc clear',
  GSEARCH: 'type query  ⏎ search  Esc cancel',
  GRESULTS: '↑↓ select  ⏎ open  Esc back',
  COMMAND: 'type command  ⏎ run  Esc close',
};

export function StatusBar({ mode, cwd, openFilePath, dirty, message }: Props) {
  const file = openFilePath ? shorten(openFilePath, cwd) : '(no file)';
  return (
    <Box flexDirection="column">
      <Box>
        <Text backgroundColor="blue" color="white" bold>
          {` ${mode} `}
        </Text>
        <Text> {file}</Text>
        {dirty ? <Text color="yellow"> ●</Text> : null}
        {message ? <Text color="green"> — {message}</Text> : null}
      </Box>
      <Box>
        <Text dimColor>{HINTS[mode]}</Text>
      </Box>
    </Box>
  );
}

// Display a path relative to cwd when possible, else the basename.
function shorten(p: string, cwd: string): string {
  if (p.startsWith(cwd + '/')) return p.slice(cwd.length + 1);
  return p;
}
