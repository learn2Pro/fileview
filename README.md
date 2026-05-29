# fileview

A terminal file browser TUI built with **Node.js + [Ink](https://github.com/vadimdemedes/ink)**.
File tree, file preview with syntax highlighting, a built-in editor, in-directory
shell command execution, and in-file + global (ripgrep) search — all in one terminal UI.

## Features

- **File tree** — navigate, expand/collapse directories (lazy-loaded).
- **Preview** — scrollable, syntax-highlighted read-only viewer.
- **Built-in editor** — edit files in-place with a synthetic cursor, save with `Ctrl+S`.
- **Shell command** — run a command in the working directory, view its output, and
  the tree auto-refreshes afterwards.
- **In-file search** — find within the open file, jump between matches.
- **Global search** — content search across the tree, preferring system `ripgrep`
  (`rg`), with a dependency-free JS fallback when `rg` isn't installed.

## Requirements

- Node.js >= 22
- Optional: [`ripgrep`](https://github.com/BurntSushi/ripgrep) on `PATH` for fast
  global search (otherwise a built-in JS search is used automatically).

## Install & run

```bash
npm install           # uses the registry from your .npmrc
npm run dev -- <dir>   # run from source (defaults to current directory)

# or build and run the compiled output:
npm run build
node dist/cli.js <dir>

# optional: make `fileview` available locally (no npm publish)
npm link
fileview <dir>
```

## Keybindings

| Mode | Keys | Action |
|------|------|--------|
| **Tree (NAV)** | `↑`/`↓` | move selection |
| | `←`/`→` | collapse / expand (or jump to parent) |
| | `Enter` | open file (or toggle folder) |
| | `e` | edit selected file |
| | `/` | find in open file |
| | `g` | global search |
| | `!` or `:` | run a shell command |
| | `Tab` | focus the preview |
| | `q` | quit |
| **Preview** | `↑`/`↓`, `PgUp`/`PgDn` | scroll |
| | `e` `/` `g` `!` | edit / find / grep / command |
| | `Tab` / `Esc` | back to tree |
| **Editor (EDIT)** | typing, arrows | edit & move |
| | `Ctrl+A` / `Ctrl+E` | line start / end |
| | `Ctrl+S` | save |
| | `Esc` | exit (twice to discard unsaved changes) |
| **Find** | type + `Enter` | search; then `n`/`N` to cycle, `Esc` to clear |
| **Global search** | type + `Enter` | search; `↑`/`↓` select, `Enter` open hit, `Esc` back |
| **Command** | type + `Enter` | run; `↑`/`↓` scroll output, `Esc` close |

## Scope / known limitations (v1)

- **Commands are non-interactive (capture mode).** Output is collected and shown;
  interactive programs like `vim` or `top` are not supported.
- **No undo/redo** in the editor yet (the buffer is a pure reducer, so it's a
  natural follow-up).
- **Large/binary files** open read-only in the preview; editing is refused above
  ~2 MB / 50k lines or when binary content is detected.
- The editor handles code points and East-Asian width and expands tabs for
  display; full grapheme-cluster (ZWJ/combining) support is out of scope for v1.

## Architecture

- `src/cli.tsx` — entry point; enters the alternate screen and renders the app.
- `src/app.tsx` — root state machine (a `Mode` enum routes keystrokes via
  `useInput({ isActive })` gating) and layout.
- `src/components/` — `FileTree`, `Preview`, `Editor`, `CommandBar`,
  `SearchPanel`, `StatusBar`, `SingleLineInput`.
- `src/hooks/` — `useFileTree`, `useEditorBuffer` (the editor's reducer),
  `useTerminalSize`.
- `src/lib/` — pure, React-free helpers: `fs`, `ripgrep`, `jsSearch`, `shell`,
  `highlight`, `text`, `altScreen`.
