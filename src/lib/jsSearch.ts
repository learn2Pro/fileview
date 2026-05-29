// Dependency-free recursive content search, used as a fallback when ripgrep is
// not installed. Walks the directory tree, skips VCS/dependency/dot dirs and
// binary files, and matches lines case-insensitively. Bounded and cooperative
// (yields periodically) so it doesn't block the UI.
import { promises as fsp } from 'node:fs';
import { join } from 'node:path';
import { looksBinary } from './fs.js';
import type { SearchHit } from '../types.js';

const SKIP_DIRS = new Set(['.git', 'node_modules', '.svn', '.hg', 'dist', 'build']);
const MAX_HITS = 1000;
const MAX_FILE_BYTES = 1024 * 1024; // skip files larger than 1 MB

export async function jsSearch(query: string, root: string): Promise<SearchHit[]> {
  const hits: SearchHit[] = [];
  if (!query) return hits;
  const needle = query.toLowerCase();
  let sinceYield = 0;

  const walk = async (dir: string): Promise<void> => {
    if (hits.length >= MAX_HITS) return;
    let entries;
    try {
      entries = await fsp.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (hits.length >= MAX_HITS) return;
      const full = join(dir, e.name);
      if (e.isDirectory()) {
        if (SKIP_DIRS.has(e.name) || e.name.startsWith('.')) continue;
        await walk(full);
      } else if (e.isFile()) {
        await scanFile(full);
      }
    }
  };

  const scanFile = async (file: string): Promise<void> => {
    let buf: Buffer;
    try {
      const stat = await fsp.stat(file);
      if (stat.size > MAX_FILE_BYTES) return;
      buf = await fsp.readFile(file);
    } catch {
      return;
    }
    if (looksBinary(buf)) return;

    const lines = buf.toString('utf8').split('\n');
    for (let i = 0; i < lines.length; i++) {
      const idx = lines[i].toLowerCase().indexOf(needle);
      if (idx >= 0) {
        hits.push({ file, line: i + 1, column: idx + 1, text: lines[i] });
        if (hits.length >= MAX_HITS) return;
      }
    }

    // Yield to the event loop occasionally to keep the UI responsive.
    if (++sinceYield >= 50) {
      sinceYield = 0;
      await new Promise((r) => setImmediate(r));
    }
  };

  await walk(root);
  return hits;
}
