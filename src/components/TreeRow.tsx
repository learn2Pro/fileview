// A single file-tree row: indentation, expand marker, icon, name.
import React from 'react';
import { Text } from 'ink';
import type { FileNode } from '../types.js';

interface Props {
  node: FileNode;
  selected: boolean;
  focused: boolean; // whether the tree pane currently has focus
  width: number;
}

export const TreeRow = React.memo(function TreeRow({ node, selected, focused, width }: Props) {
  const caret = selected ? '▶' : ' ';
  const indent = '  '.repeat(node.depth);
  const marker = node.isDir ? (node.expanded ? '▾ ' : '▸ ') : '  ';
  const icon = node.isDir ? '📁' : '📄';
  let label = `${caret}${indent}${marker}${icon} ${node.name}`;
  // Clip to the pane width to avoid wrapping (which breaks the scroll window).
  if (label.length > width) label = label.slice(0, Math.max(0, width - 1)) + '…';

  if (selected) {
    return (
      <Text backgroundColor={focused ? 'cyan' : 'gray'} color="black" wrap="truncate">
        {label}
      </Text>
    );
  }
  return (
    <Text color={node.isDir ? 'cyan' : undefined} wrap="truncate">
      {label}
    </Text>
  );
});
