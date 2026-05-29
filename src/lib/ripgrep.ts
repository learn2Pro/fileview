// Global content search via ripgrep (`rg`), with a dependency-free JS fallback
// when rg isn't installed. Prefers `rg --json` for robust parsing of paths and
// text that contain colons.
import { spawn } from 'node:child_process';
import { jsSearch } from './jsSearch.js';
import type { SearchEngine, SearchHit } from '../types.js';

const MAX_HITS = 1000;

export interface SearchOutcome {
  hits: SearchHit[];
  engine: SearchEngine;
}

// Cache whether rg is available for the lifetime of the process.
let rgAvailable: boolean | null = null;

export async function globalSearch(query: string, root: string): Promise<SearchOutcome> {
  if (!query) return { hits: [], engine: rgAvailable === false ? 'js' : 'rg' };

  if (rgAvailable === false) {
    return { hits: await jsSearch(query, root), engine: 'js' };
  }

  try {
    const hits = await runRipgrep(query, root);
    rgAvailable = true;
    return { hits, engine: 'rg' };
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT' || (err as Error).message === 'rg-missing') {
      rgAvailable = false;
      return { hits: await jsSearch(query, root), engine: 'js' };
    }
    // Other errors (e.g. no matches exits non-zero) -> empty result via rg.
    rgAvailable = true;
    return { hits: [], engine: 'rg' };
  }
}

function runRipgrep(query: string, root: string): Promise<SearchHit[]> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      'rg',
      ['--json', '--smart-case', '--max-count', '50', '--', query, root],
      { env: process.env }
    );

    const hits: SearchHit[] = [];
    let buffer = '';
    let spawnFailed = false;

    child.on('error', (err) => {
      spawnFailed = true;
      reject(err); // ENOENT bubbles here when rg is missing
    });

    child.stdout.on('data', (chunk: Buffer) => {
      buffer += chunk.toString();
      let nl;
      while ((nl = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, nl);
        buffer = buffer.slice(nl + 1);
        if (!line) continue;
        parseRgLine(line, hits);
        if (hits.length >= MAX_HITS) {
          child.kill();
          break;
        }
      }
    });

    child.on('close', (code) => {
      if (spawnFailed) return;
      // rg exit codes: 0 = matches, 1 = no matches, 2 = error.
      if (code === 2 && hits.length === 0) {
        // Could be a bad pattern; treat as empty rather than failing hard.
        resolve(hits);
        return;
      }
      resolve(hits);
    });
  });
}

interface RgMatchEvent {
  type: string;
  data: {
    path?: { text?: string };
    line_number?: number;
    lines?: { text?: string };
    submatches?: Array<{ start: number }>;
  };
}

function parseRgLine(line: string, hits: SearchHit[]): void {
  let evt: RgMatchEvent;
  try {
    evt = JSON.parse(line) as RgMatchEvent;
  } catch {
    return;
  }
  if (evt.type !== 'match') return;
  const file = evt.data.path?.text;
  const lineNo = evt.data.line_number;
  const text = evt.data.lines?.text ?? '';
  if (!file || !lineNo) return;
  const column = (evt.data.submatches?.[0]?.start ?? 0) + 1;
  hits.push({ file, line: lineNo, column, text: text.replace(/\r?\n$/, '') });
}
