// Shared types for the fileview TUI.

export type Mode =
  | 'NAV' // file tree focused: arrow nav, expand/collapse
  | 'PREVIEW' // right pane focused: scroll the read-only viewer
  | 'EDIT' // editor active: captures nearly all keys
  | 'FIND' // in-file search input is open
  | 'FIND_NAV' // jumping between in-file matches (n/N)
  | 'GSEARCH' // global search query input open
  | 'GRESULTS' // browsing global search results
  | 'COMMAND'; // shell command input / output shown

export interface FileNode {
  path: string;
  name: string;
  isDir: boolean;
  depth: number;
  expanded: boolean;
  childrenLoaded: boolean;
  children: FileNode[];
}

/** A single in-file search match. */
export interface Match {
  row: number;
  colStart: number;
  colEnd: number;
}

/** A global search hit (one matching line). */
export interface SearchHit {
  file: string; // absolute path
  line: number; // 1-based line number
  column: number; // 1-based column of first match on the line
  text: string; // the matching line's text (trimmed of trailing newline)
}

export type SearchEngine = 'rg' | 'js';
