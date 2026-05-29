// Filesystem helpers. Pure (no React); safe to unit-test.
import { promises as fsp, readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface DirEntry {
  name: string;
  path: string;
  isDir: boolean;
}

/**
 * Read a directory's immediate children, sorted directories-first then by name
 * (case-insensitive). Unreadable entries are skipped. Returns [] on error.
 */
export async function readDir(dir: string): Promise<DirEntry[]> {
  let entries;
  try {
    entries = await fsp.readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }

  const out: DirEntry[] = [];
  for (const e of entries) {
    // For symlinks, isDirectory() is false; resolve lazily would be costly, so
    // treat symlinks as files for navigation purposes (good enough for v1).
    out.push({ name: e.name, path: join(dir, e.name), isDir: e.isDirectory() });
  }

  out.sort((a, b) => {
    if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
    return a.name.toLowerCase().localeCompare(b.name.toLowerCase());
  });
  return out;
}

export interface FileReadResult {
  lines: string[];
  isBinary: boolean;
  truncated: boolean;
  /** newline style detected in the original file, for faithful saving */
  eol: '\n' | '\r\n';
  /** whether the original file ended with a trailing newline */
  trailingNewline: boolean;
  byteSize: number;
}

const MAX_EDIT_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_LINES = 50_000;

/** Heuristic: a NUL byte in the first 8 KB means "binary". */
export function looksBinary(buf: Buffer): boolean {
  const n = Math.min(buf.length, 8192);
  for (let i = 0; i < n; i++) {
    if (buf[i] === 0) return true;
  }
  return false;
}

/**
 * Read a file's text safely. Detects binary content and over-large files; in
 * those cases `lines` holds a short notice and the corresponding flag is set.
 */
export async function readFileSafe(path: string): Promise<FileReadResult> {
  let buf: Buffer;
  try {
    buf = await fsp.readFile(path);
  } catch (err) {
    return {
      lines: [`<unable to read file: ${(err as Error).message}>`],
      isBinary: false,
      truncated: false,
      eol: '\n',
      trailingNewline: false,
      byteSize: 0,
    };
  }

  const byteSize = buf.length;

  if (looksBinary(buf)) {
    return {
      lines: ['<binary file>'],
      isBinary: true,
      truncated: false,
      eol: '\n',
      trailingNewline: false,
      byteSize,
    };
  }

  const text = buf.toString('utf8');
  const eol: '\n' | '\r\n' = text.includes('\r\n') ? '\r\n' : '\n';
  const trailingNewline = /\n$/.test(text);
  // Normalise to \n for the in-memory buffer; restore eol on save.
  const normalised = text.replace(/\r\n/g, '\n');
  // Drop a single trailing newline so we don't show a phantom empty last line;
  // it's restored on save via trailingNewline.
  const body = trailingNewline ? normalised.slice(0, -1) : normalised;
  let lines = body.length === 0 && trailingNewline ? [''] : body.split('\n');

  let truncated = false;
  if (lines.length > MAX_LINES || byteSize > MAX_EDIT_BYTES) {
    truncated = true;
    if (lines.length > MAX_LINES) lines = lines.slice(0, MAX_LINES);
  }

  return { lines, isBinary: false, truncated, eol, trailingNewline, byteSize };
}

/** Whether a file is small/text enough to edit in the built-in editor. */
export function isEditable(res: FileReadResult): boolean {
  return !res.isBinary && !res.truncated && res.byteSize <= MAX_EDIT_BYTES;
}

/**
 * Write lines back to disk using the file's original EOL and trailing-newline
 * convention.
 */
export async function writeFileLines(
  path: string,
  lines: string[],
  eol: '\n' | '\r\n',
  trailingNewline: boolean
): Promise<void> {
  let text = lines.join(eol);
  if (trailingNewline) text += eol;
  await fsp.writeFile(path, text, 'utf8');
}

/** Synchronous binary check for a quick pre-read (used by JS search walk). */
export function isBinaryFileSync(path: string): boolean {
  try {
    const fd = readFileSync(path);
    return looksBinary(fd);
  } catch {
    return true;
  }
}
