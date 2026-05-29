// The editor's brain: a pure reducer over a text buffer + cursor. Every
// keystroke is a transition, which keeps the logic testable and makes undo
// (a future state stack) easy to add. Columns are code-point indices.
import { useReducer } from 'react';
import { toCodePoints, cpLength } from '../lib/text.js';

export interface Cursor {
  row: number;
  col: number; // code-point index into lines[row]
}

export interface EditorState {
  path: string;
  lines: string[];
  cursor: Cursor;
  goalCol: number; // preferred column for vertical motion
  dirty: boolean;
  eol: '\n' | '\r\n';
  trailingNewline: boolean;
}

export type EditorAction =
  | { type: 'LOAD'; path: string; lines: string[]; eol: '\n' | '\r\n'; trailingNewline: boolean }
  | { type: 'INSERT_TEXT'; text: string }
  | { type: 'INSERT_NEWLINE' }
  | { type: 'BACKSPACE' }
  | { type: 'DELETE' }
  | { type: 'MOVE'; dr: number; dc: number }
  | { type: 'MOVE_HOME' }
  | { type: 'MOVE_END' }
  | { type: 'MOVE_DOC_START' }
  | { type: 'MOVE_DOC_END' }
  | { type: 'PAGE'; rows: number } // positive = down
  | { type: 'SET_CURSOR'; row: number; col: number }
  | { type: 'MARK_SAVED' };

function clampRow(lines: string[], row: number): number {
  return Math.max(0, Math.min(row, lines.length - 1));
}

function clampCol(lines: string[], row: number, col: number): number {
  return Math.max(0, Math.min(col, cpLength(lines[row] ?? '')));
}

function splitAt(line: string, col: number): [string, string] {
  const cps = toCodePoints(line);
  return [cps.slice(0, col).join(''), cps.slice(col).join('')];
}

export function editorReducer(state: EditorState, action: EditorState | EditorAction): EditorState {
  // Allow replacing whole state (used by LOAD wrapper); narrow by checking type.
  if (!('type' in action)) return action;

  switch (action.type) {
    case 'LOAD':
      return {
        path: action.path,
        lines: action.lines.length > 0 ? action.lines : [''],
        cursor: { row: 0, col: 0 },
        goalCol: 0,
        dirty: false,
        eol: action.eol,
        trailingNewline: action.trailingNewline,
      };

    case 'INSERT_TEXT': {
      const { row, col } = state.cursor;
      const line = state.lines[row] ?? '';
      const [before, after] = splitAt(line, col);
      // Normalise newlines in pasted text.
      const parts = action.text.replace(/\r\n/g, '\n').split('\n');
      const lines = state.lines.slice();
      if (parts.length === 1) {
        const inserted = before + parts[0] + after;
        lines[row] = inserted;
        const newCol = col + cpLength(parts[0]);
        return { ...state, lines, cursor: { row, col: newCol }, goalCol: newCol, dirty: true };
      }
      // Multi-line insert.
      const newBlock: string[] = [];
      newBlock.push(before + parts[0]);
      for (let i = 1; i < parts.length - 1; i++) newBlock.push(parts[i]);
      const lastPart = parts[parts.length - 1];
      newBlock.push(lastPart + after);
      lines.splice(row, 1, ...newBlock);
      const newRow = row + parts.length - 1;
      const newCol = cpLength(lastPart);
      return { ...state, lines, cursor: { row: newRow, col: newCol }, goalCol: newCol, dirty: true };
    }

    case 'INSERT_NEWLINE': {
      const { row, col } = state.cursor;
      const line = state.lines[row] ?? '';
      const [before, after] = splitAt(line, col);
      const lines = state.lines.slice();
      lines.splice(row, 1, before, after);
      return { ...state, lines, cursor: { row: row + 1, col: 0 }, goalCol: 0, dirty: true };
    }

    case 'BACKSPACE': {
      const { row, col } = state.cursor;
      const lines = state.lines.slice();
      if (col > 0) {
        const cps = toCodePoints(lines[row]);
        cps.splice(col - 1, 1);
        lines[row] = cps.join('');
        return { ...state, lines, cursor: { row, col: col - 1 }, goalCol: col - 1, dirty: true };
      }
      if (row > 0) {
        const prevLen = cpLength(lines[row - 1]);
        lines[row - 1] = lines[row - 1] + lines[row];
        lines.splice(row, 1);
        return { ...state, lines, cursor: { row: row - 1, col: prevLen }, goalCol: prevLen, dirty: true };
      }
      return state;
    }

    case 'DELETE': {
      const { row, col } = state.cursor;
      const lines = state.lines.slice();
      const cps = toCodePoints(lines[row] ?? '');
      if (col < cps.length) {
        cps.splice(col, 1);
        lines[row] = cps.join('');
        return { ...state, lines, dirty: true };
      }
      if (row < lines.length - 1) {
        lines[row] = lines[row] + lines[row + 1];
        lines.splice(row + 1, 1);
        return { ...state, lines, dirty: true };
      }
      return state;
    }

    case 'MOVE': {
      let { row, col } = state.cursor;
      let goalCol = state.goalCol;
      if (action.dc !== 0) {
        col += action.dc;
        if (col < 0) {
          // Move to end of previous line.
          if (row > 0) {
            row -= 1;
            col = cpLength(state.lines[row]);
          } else {
            col = 0;
          }
        } else if (col > cpLength(state.lines[row] ?? '')) {
          // Move to start of next line.
          if (row < state.lines.length - 1) {
            row += 1;
            col = 0;
          } else {
            col = cpLength(state.lines[row] ?? '');
          }
        }
        goalCol = col;
      }
      if (action.dr !== 0) {
        row = clampRow(state.lines, row + action.dr);
        col = Math.min(goalCol, cpLength(state.lines[row] ?? ''));
      }
      return { ...state, cursor: { row, col }, goalCol };
    }

    case 'MOVE_HOME':
      return { ...state, cursor: { row: state.cursor.row, col: 0 }, goalCol: 0 };

    case 'MOVE_END': {
      const end = cpLength(state.lines[state.cursor.row] ?? '');
      return { ...state, cursor: { row: state.cursor.row, col: end }, goalCol: end };
    }

    case 'MOVE_DOC_START':
      return { ...state, cursor: { row: 0, col: 0 }, goalCol: 0 };

    case 'MOVE_DOC_END': {
      const row = state.lines.length - 1;
      const col = cpLength(state.lines[row] ?? '');
      return { ...state, cursor: { row, col }, goalCol: col };
    }

    case 'PAGE': {
      const row = clampRow(state.lines, state.cursor.row + action.rows);
      const col = Math.min(state.goalCol, cpLength(state.lines[row] ?? ''));
      return { ...state, cursor: { row, col } };
    }

    case 'SET_CURSOR': {
      const row = clampRow(state.lines, action.row);
      const col = clampCol(state.lines, row, action.col);
      return { ...state, cursor: { row, col }, goalCol: col };
    }

    case 'MARK_SAVED':
      return { ...state, dirty: false };

    default:
      return state;
  }
}

const INITIAL: EditorState = {
  path: '',
  lines: [''],
  cursor: { row: 0, col: 0 },
  goalCol: 0,
  dirty: false,
  eol: '\n',
  trailingNewline: true,
};

export function useEditorBuffer() {
  return useReducer(editorReducer, INITIAL);
}
