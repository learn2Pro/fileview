// The built-in multi-line editor. Renders a vertical + horizontal scroll
// window around the cursor and draws a synthetic (inverse-video) cursor, since
// the real terminal cursor isn't reliable inside the alt-screen layout.
import React from 'react';
import { Box, Text } from 'ink';
import type { EditorState } from '../hooks/useEditorBuffer.js';
import { expandTabs, cursorDisplayCol } from '../lib/text.js';

interface Props {
  state: EditorState;
  focused: boolean;
  width: number;
  height: number;
}

const SCROLLOFF = 2;

export function Editor({ state, focused, width, height }: Props) {
  const { lines, cursor } = state;
  const rowCount = Math.max(1, height - 3); // border (2) + title (1)
  const gutterWidth = String(lines.length).length + 1;
  const textWidth = Math.max(4, width - 2 - gutterWidth);

  // Vertical window: keep the cursor row visible with a small scrolloff.
  let top = 0;
  if (lines.length > rowCount) {
    top = Math.max(
      0,
      Math.min(cursor.row - Math.floor(rowCount / 2), lines.length - rowCount)
    );
    // Tighten with scrolloff near the cursor.
    if (cursor.row - top < SCROLLOFF) top = Math.max(0, cursor.row - SCROLLOFF);
    if (top + rowCount - cursor.row < SCROLLOFF)
      top = Math.min(lines.length - rowCount, cursor.row - rowCount + 1 + SCROLLOFF);
    top = Math.max(0, Math.min(top, lines.length - rowCount));
  }

  // Horizontal window: keep the cursor's display column visible.
  const curDC = cursorDisplayCol(lines[cursor.row] ?? '', cursor.col);
  let left = 0;
  if (curDC >= textWidth) left = curDC - textWidth + 1;

  const window = lines.slice(top, top + rowCount);
  const title = ` Edit  ${cursor.row + 1}:${cursor.col + 1}${state.dirty ? '  ●' : ''}`;

  return (
    <Box
      flexDirection="column"
      width={width}
      height={height}
      borderStyle="single"
      borderColor={focused ? 'magenta' : 'gray'}
      overflow="hidden"
    >
      <Text bold>{title}</Text>
      {window.map((line, i) => {
        const rowIndex = top + i;
        const isCursorRow = rowIndex === cursor.row;
        const expanded = expandTabs(line);
        const slice = expanded.slice(left, left + textWidth);
        const num = String(rowIndex + 1).padStart(gutterWidth - 1, ' ');

        return (
          <Box key={rowIndex}>
            <Text dimColor>{num} </Text>
            {isCursorRow && focused ? (
              <CursorLine slice={slice} caretDC={curDC - left} />
            ) : (
              <Text wrap="truncate">{slice.length === 0 ? ' ' : slice}</Text>
            )}
          </Box>
        );
      })}
    </Box>
  );
}

// Render a line with a synthetic inverse cursor at the given display offset.
function CursorLine({ slice, caretDC }: { slice: string; caretDC: number }) {
  const rel = Math.max(0, caretDC);
  const before = slice.slice(0, rel);
  const at = slice.slice(rel, rel + 1) || ' ';
  const after = slice.slice(rel + 1);
  return (
    <Text wrap="truncate">
      {before}
      <Text inverse>{at}</Text>
      {after}
    </Text>
  );
}
