// Text utilities for the editor: code-point aware splitting/slicing and
// display-width helpers (CJK/wide chars). Tabs are expanded for display only.
import stringWidth from 'string-width';

export const TAB_WIDTH = 4;

/** Split a string into an array of code points (handles astral chars). */
export function toCodePoints(s: string): string[] {
  return Array.from(s);
}

/** Code-point length of a string. */
export function cpLength(s: string): number {
  return toCodePoints(s).length;
}

/** Slice a string by code-point indices. */
export function cpSlice(s: string, start: number, end?: number): string {
  return toCodePoints(s).slice(start, end).join('');
}

/** Expand tabs to spaces for display, given a starting display column. */
export function expandTabs(s: string, startCol = 0): string {
  let out = '';
  let col = startCol;
  for (const ch of s) {
    if (ch === '\t') {
      const next = col + (TAB_WIDTH - (col % TAB_WIDTH));
      out += ' '.repeat(next - col);
      col = next;
    } else {
      out += ch;
      col += stringWidth(ch);
    }
  }
  return out;
}

/** Display width of a string, expanding tabs. */
export function displayWidth(s: string): number {
  return expandTabs(s).length;
}

/**
 * Display column of a code-point cursor position within a line (tabs expanded,
 * wide chars counted). Used to place the synthetic cursor.
 */
export function cursorDisplayCol(line: string, col: number): number {
  const cps = toCodePoints(line);
  let dc = 0;
  for (let i = 0; i < col && i < cps.length; i++) {
    const ch = cps[i];
    if (ch === '\t') dc += TAB_WIDTH - (dc % TAB_WIDTH);
    else dc += stringWidth(ch);
  }
  return dc;
}
