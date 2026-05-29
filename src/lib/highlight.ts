// Syntax highlighting for the preview pane via cli-highlight, which returns an
// ANSI-colored string we can drop into <Text>. Results are cached per file
// path + content length so re-renders don't re-highlight.
import { extname } from 'node:path';
import { highlight, supportsLanguage } from 'cli-highlight';

// Map file extensions to highlight.js language names. Unmapped extensions fall
// back to auto-detection (or plain text if that fails).
const EXT_LANG: Record<string, string> = {
  '.js': 'javascript',
  '.jsx': 'javascript',
  '.mjs': 'javascript',
  '.cjs': 'javascript',
  '.ts': 'typescript',
  '.tsx': 'typescript',
  '.json': 'json',
  '.md': 'markdown',
  '.markdown': 'markdown',
  '.py': 'python',
  '.rb': 'ruby',
  '.go': 'go',
  '.rs': 'rust',
  '.java': 'java',
  '.c': 'c',
  '.h': 'c',
  '.cpp': 'cpp',
  '.cc': 'cpp',
  '.hpp': 'cpp',
  '.cs': 'csharp',
  '.sh': 'bash',
  '.bash': 'bash',
  '.zsh': 'bash',
  '.yml': 'yaml',
  '.yaml': 'yaml',
  '.toml': 'ini',
  '.ini': 'ini',
  '.html': 'html',
  '.htm': 'html',
  '.xml': 'xml',
  '.css': 'css',
  '.scss': 'scss',
  '.less': 'less',
  '.sql': 'sql',
  '.php': 'php',
  '.swift': 'swift',
  '.kt': 'kotlin',
  '.lua': 'lua',
  '.dockerfile': 'dockerfile',
};

function languageFor(path: string): string | undefined {
  const ext = extname(path).toLowerCase();
  const lang = EXT_LANG[ext];
  if (lang && supportsLanguage(lang)) return lang;
  return undefined;
}

const cache = new Map<string, string[]>();

/**
 * Highlight file text, returning an array of ANSI-colored lines aligned 1:1
 * with the input lines. On any failure, returns the plain lines unchanged.
 */
export function highlightLines(path: string, lines: string[]): string[] {
  const key = `${path}:${lines.length}:${lines[0]?.length ?? 0}`;
  const cached = cache.get(key);
  if (cached) return cached;

  let result: string[];
  try {
    const language = languageFor(path);
    const colored = highlight(lines.join('\n'), {
      language,
      ignoreIllegals: true,
    });
    result = colored.split('\n');
    // Defensive: if highlighting changed the line count, fall back to plain.
    if (result.length !== lines.length) result = lines;
  } catch {
    result = lines;
  }

  cache.set(key, result);
  // Bound the cache.
  if (cache.size > 50) {
    const first = cache.keys().next().value;
    if (first !== undefined) cache.delete(first);
  }
  return result;
}
