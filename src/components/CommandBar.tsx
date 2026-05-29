// Right-pane panel for shell command execution: shows the running state and
// the captured output with a vertical scroll window. The command *input* is
// the bottom input bar (SingleLineInput); this renders the result.
import React from 'react';
import { Box, Text } from 'ink';

export type CommandPhase = 'input' | 'running' | 'output';

interface Props {
  phase: CommandPhase;
  command: string;
  output: string[];
  exitCode: number | null;
  scrollTop: number;
  truncated: boolean;
  width: number;
  height: number;
}

export function CommandBar({
  phase,
  command,
  output,
  exitCode,
  scrollTop,
  truncated,
  width,
  height,
}: Props) {
  const rowCount = Math.max(1, height - 3);
  const top = Math.max(0, Math.min(scrollTop, Math.max(0, output.length - 1)));
  const window = output.slice(top, top + rowCount);

  let title = ' Command';
  if (phase === 'running') title = ` Command  running: ${command}`;
  else if (phase === 'output') {
    const status = exitCode === 0 ? 'ok' : `exit ${exitCode}`;
    title = ` Command  [${status}]  ${lineInfo(top, rowCount, output.length)}${
      truncated ? '  [truncated]' : ''
    }`;
  }

  return (
    <Box
      flexDirection="column"
      width={width}
      height={height}
      borderStyle="single"
      borderColor="green"
      overflow="hidden"
    >
      <Text bold>{title}</Text>
      {phase === 'input' ? (
        <Text dimColor> Type a command below and press Enter…</Text>
      ) : phase === 'running' ? (
        <Text color="yellow"> ⏳ running…</Text>
      ) : output.length === 0 ? (
        <Text dimColor> (no output)</Text>
      ) : (
        window.map((line, i) => (
          <Text key={top + i} wrap="truncate">
            {line.length === 0 ? ' ' : line}
          </Text>
        ))
      )}
    </Box>
  );
}

function lineInfo(top: number, rowCount: number, total: number): string {
  if (total === 0) return '0 lines';
  const last = Math.min(total, top + rowCount);
  return `${top + 1}-${last}/${total}`;
}
