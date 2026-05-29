// In-file search: scan an array of lines for all occurrences of a query.
// Case-insensitive substring match by default. Columns are code-point indices
// so they line up with the editor/preview rendering.
import { toCodePoints } from './text.js';
import type { Match } from '../types.js';

export function findMatches(lines: string[], query: string): Match[] {
  if (!query) return [];
  const needle = query.toLowerCase();
  const matches: Match[] = [];

  for (let row = 0; row < lines.length; row++) {
    const line = lines[row];
    const hay = line.toLowerCase();
    let from = 0;
    // Find every (possibly overlapping-safe) occurrence on the line.
    for (;;) {
      const idx = hay.indexOf(needle, from);
      if (idx < 0) break;
      // Convert UTF-16 indices to code-point indices for rendering alignment.
      const colStart = toCodePoints(line.slice(0, idx)).length;
      const colEnd = colStart + toCodePoints(line.slice(idx, idx + query.length)).length;
      matches.push({ row, colStart, colEnd });
      from = idx + Math.max(1, query.length);
    }
  }
  return matches;
}

/** Index of the first match at or after a given row, for "search from here". */
export function nextMatchFrom(matches: Match[], row: number): number {
  if (matches.length === 0) return -1;
  for (let i = 0; i < matches.length; i++) {
    if (matches[i].row >= row) return i;
  }
  return 0; // wrap to the top
}
