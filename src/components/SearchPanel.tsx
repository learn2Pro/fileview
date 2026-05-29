// Right-pane panel for global search results: a scrollable, selectable list of
// hits (file:line + matching text). The query input itself is the bottom bar.
import React from 'react';
import { Box, Text } from 'ink';
import { relative } from 'node:path';
import type { SearchEngine, SearchHit } from '../types.js';

interface Props {
  query: string;
  hits: SearchHit[];
  selected: number;
  engine: SearchEngine;
  running: boolean;
  cwd: string;
  width: number;
  height: number;
}

export function SearchPanel({
  query,
  hits,
  selected,
  engine,
  running,
  cwd,
  width,
  height,
}: Props) {
  const rowCount = Math.max(1, height - 3);
  const innerWidth = Math.max(8, width - 2);

  let top = 0;
  if (hits.length > rowCount) {
    const half = Math.floor(rowCount / 2);
    top = Math.max(0, Math.min(selected - half, hits.length - rowCount));
  }
  const window = hits.slice(top, top + rowCount);

  const title = running
    ? ` Search  searching… (${engine})`
    : ` Search  ${hits.length} hits for "${query}" (${engine})`;

  return (
    <Box
      flexDirection="column"
      width={width}
      height={height}
      borderStyle="single"
      borderColor="yellow"
      overflow="hidden"
    >
      <Text bold>{title}</Text>
      {running ? (
        <Text color="yellow"> ⏳ searching…</Text>
      ) : hits.length === 0 ? (
        <Text dimColor> (no results)</Text>
      ) : (
        window.map((hit, i) => {
          const idx = top + i;
          const isSel = idx === selected;
          const loc = `${relative(cwd, hit.file)}:${hit.line}`;
          let label = `${isSel ? '▶' : ' '} ${loc}  ${hit.text.trim()}`;
          if (label.length > innerWidth) label = label.slice(0, innerWidth - 1) + '…';
          return (
            <Text key={idx} wrap="truncate" backgroundColor={isSel ? 'blue' : undefined} color={isSel ? 'white' : undefined}>
              {label}
            </Text>
          );
        })
      )}
    </Box>
  );
}
