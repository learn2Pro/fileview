// Right pane: read-only file viewer with a vertical scroll window, syntax
// highlighting, and (from M4) in-file match highlighting.
import React, { useMemo } from 'react';
import { Box, Text } from 'ink';
import { highlightLines } from '../lib/highlight.js';
import type { Match } from '../types.js';

interface Props {
  path: string | null;
  lines: string[]; // raw text lines (no ANSI)
  scrollTop: number;
  isBinary: boolean;
  truncated: boolean;
  focused: boolean;
  width: number;
  height: number;
  matches?: Match[]; // in-file search matches to highlight
  currentMatch?: number; // index into matches of the active one
}

export function Preview({
  path,
  lines,
  scrollTop,
  isBinary,
  truncated,
  focused,
  width,
  height,
  matches,
  currentMatch,
}: Props) {
  // Reserve 2 rows for border, 1 for title.
  const rowCount = Math.max(1, height - 3);
  const innerWidth = Math.max(4, width - 2);

  const useHighlight = path && !isBinary && lines.length > 0;
  const rendered = useMemo(
    () => (useHighlight ? highlightLines(path!, lines) : lines),
    [useHighlight, path, lines]
  );

  const top = Math.max(0, Math.min(scrollTop, Math.max(0, lines.length - 1)));
  const window = rendered.slice(top, top + rowCount);

  // Map line index -> matches on that line, for highlight rendering.
  const matchesByRow = useMemo(() => {
    const m = new Map<number, Match[]>();
    if (matches) {
      for (const mt of matches) {
        const arr = m.get(mt.row) ?? [];
        arr.push(mt);
        m.set(mt.row, arr);
      }
    }
    return m;
  }, [matches]);

  const activeMatch = matches && currentMatch != null ? matches[currentMatch] : undefined;

  const title = path
    ? ` Preview  ${lineInfo(top, rowCount, lines.length)}${isBinary ? '  [binary]' : ''}${
        truncated ? '  [truncated]' : ''
      }`
    : ' Preview';

  return (
    <Box
      flexDirection="column"
      width={width}
      height={height}
      borderStyle="single"
      borderColor={focused ? 'cyan' : 'gray'}
      overflow="hidden"
    >
      <Text bold>{title}</Text>
      {!path ? (
        <Text dimColor> (select a file and press Enter)</Text>
      ) : isBinary ? (
        <Text dimColor> {lines[0] ?? '<binary file>'}</Text>
      ) : (
        window.map((line, i) => {
          const rowIndex = top + i;
          const rowMatches = matchesByRow.get(rowIndex);
          if (rowMatches && rowMatches.length > 0) {
            return (
              <HighlightedLine
                key={rowIndex}
                raw={lines[rowIndex] ?? ''}
                matches={rowMatches}
                active={activeMatch && activeMatch.row === rowIndex ? activeMatch : undefined}
                width={innerWidth}
              />
            );
          }
          return (
            <Text key={rowIndex} wrap="truncate">
              {line.length === 0 ? ' ' : line}
            </Text>
          );
        })
      )}
    </Box>
  );
}

// Render a line with matched substrings highlighted. Uses raw (non-ANSI) text
// so background highlighting is clean.
function HighlightedLine({
  raw,
  matches,
  active,
  width,
}: {
  raw: string;
  matches: Match[];
  active?: Match;
  width: number;
}) {
  const clipped = raw.length > width ? raw.slice(0, width) : raw;
  const sorted = [...matches].sort((a, b) => a.colStart - b.colStart);
  const segments: React.ReactNode[] = [];
  let cursor = 0;
  sorted.forEach((m, idx) => {
    const start = Math.max(cursor, m.colStart);
    const end = Math.min(clipped.length, m.colEnd);
    if (start >= clipped.length) return;
    if (start > cursor) segments.push(<Text key={`p${idx}`}>{clipped.slice(cursor, start)}</Text>);
    if (end > start) {
      const isActive = active && active.colStart === m.colStart;
      segments.push(
        <Text key={`m${idx}`} backgroundColor={isActive ? 'yellow' : 'blue'} color="black">
          {clipped.slice(start, end)}
        </Text>
      );
      cursor = end;
    }
  });
  if (cursor < clipped.length) segments.push(<Text key="tail">{clipped.slice(cursor)}</Text>);
  return <Text wrap="truncate">{segments}</Text>;
}

function lineInfo(top: number, rowCount: number, total: number): string {
  if (total === 0) return '0 lines';
  const last = Math.min(total, top + rowCount);
  return `${top + 1}-${last}/${total}`;
}
