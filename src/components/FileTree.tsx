// Left pane: the file tree. Renders a vertical scroll-window of the flattened
// visible nodes sized to the pane height, keeping the selection in view.
import React from 'react';
import { Box, Text } from 'ink';
import type { FileNode } from '../types.js';
import { TreeRow } from './TreeRow.js';

interface Props {
  nodes: FileNode[];
  selectedIndex: number;
  focused: boolean;
  width: number;
  height: number; // total pane height including border (2) + title (1)
}

export function FileTree({ nodes, selectedIndex, focused, width, height }: Props) {
  // Reserve: 2 rows for the border, 1 for the title.
  const rowCount = Math.max(1, height - 3);
  const innerWidth = Math.max(4, width - 2);

  // Compute the scroll window so the selection stays visible.
  let top = 0;
  if (selectedIndex >= 0 && nodes.length > rowCount) {
    const half = Math.floor(rowCount / 2);
    top = Math.max(0, Math.min(selectedIndex - half, nodes.length - rowCount));
  }
  const window = nodes.slice(top, top + rowCount);

  return (
    <Box
      flexDirection="column"
      width={width}
      height={height}
      borderStyle="single"
      borderColor={focused ? 'cyan' : 'gray'}
      overflow="hidden"
    >
      <Text bold> Files{nodes.length > rowCount ? ` (${selectedIndex + 1}/${nodes.length})` : ''}</Text>
      {window.length === 0 ? (
        <Text dimColor> (empty)</Text>
      ) : (
        window.map((node, i) => (
          <TreeRow
            key={node.path}
            node={node}
            selected={top + i === selectedIndex}
            focused={focused}
            width={innerWidth}
          />
        ))
      )}
    </Box>
  );
}
