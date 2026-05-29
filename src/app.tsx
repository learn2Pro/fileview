// Root component: owns layout, mode/focus state, and the top-level key router.
//
// M4: in-file search. `/` in the preview opens a query box (FIND); Enter jumps
// to the first match (FIND_NAV) and n/N cycle through matches, with the active
// match highlighted and scrolled into view.
import React, { useCallback, useEffect, useState } from 'react';
import { Box, useApp, useInput } from 'ink';
import { useTerminalSize } from './hooks/useTerminalSize.js';
import { useFileTree } from './hooks/useFileTree.js';
import { useEditorBuffer } from './hooks/useEditorBuffer.js';
import { FileTree } from './components/FileTree.js';
import { Preview } from './components/Preview.js';
import { Editor } from './components/Editor.js';
import { StatusBar } from './components/StatusBar.js';
import { SingleLineInput } from './components/SingleLineInput.js';
import { CommandBar, type CommandPhase } from './components/CommandBar.js';
import { SearchPanel } from './components/SearchPanel.js';
import { readFileSafe, isEditable, writeFileLines, type FileReadResult } from './lib/fs.js';
import { findMatches, nextMatchFrom } from './lib/search.js';
import { runCommand } from './lib/shell.js';
import { globalSearch } from './lib/ripgrep.js';
import type { Match, Mode, SearchEngine, SearchHit } from './types.js';

interface Props {
  startDir: string;
}

interface PreviewState {
  path: string | null;
  result: FileReadResult | null;
  scrollTop: number;
  editable: boolean;
}

const EMPTY_PREVIEW: PreviewState = { path: null, result: null, scrollTop: 0, editable: false };

export function App({ startDir }: Props) {
  const { exit } = useApp();
  const { cols, rows } = useTerminalSize();

  const [mode, setMode] = useState<Mode>('NAV');
  const [message, setMessage] = useState<string>('');
  const [preview, setPreview] = useState<PreviewState>(EMPTY_PREVIEW);
  const [pendingDiscard, setPendingDiscard] = useState(false);
  const [editor, dispatch] = useEditorBuffer();

  // In-file search.
  const [findQuery, setFindQuery] = useState('');
  const [matches, setMatches] = useState<Match[]>([]);
  const [currentMatch, setCurrentMatch] = useState(0);

  // Shell command.
  const [cmdInput, setCmdInput] = useState('');
  const [cmdPhase, setCmdPhase] = useState<CommandPhase>('input');
  const [cmdOutput, setCmdOutput] = useState<string[]>([]);
  const [cmdExit, setCmdExit] = useState<number | null>(null);
  const [cmdScroll, setCmdScroll] = useState(0);
  const [cmdTruncated, setCmdTruncated] = useState(false);

  // Global search.
  const [gQuery, setGQuery] = useState('');
  const [gHits, setGHits] = useState<SearchHit[]>([]);
  const [gSelected, setGSelected] = useState(0);
  const [gEngine, setGEngine] = useState<SearchEngine>('rg');
  const [gRunning, setGRunning] = useState(false);

  const tree = useFileTree(startDir);

  useEffect(() => {
    void tree.init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Layout. A one-line input bar appears for FIND/GSEARCH and while typing a
  // command.
  const hasInputBar =
    mode === 'FIND' || mode === 'GSEARCH' || (mode === 'COMMAND' && cmdPhase === 'input');
  const statusHeight = 2;
  const mainHeight = Math.max(3, rows - statusHeight - (hasInputBar ? 1 : 0));
  const treeWidth = Math.min(40, Math.max(24, Math.floor(cols * 0.3)));
  const rightWidth = Math.max(10, cols - treeWidth);
  const previewRows = Math.max(1, mainHeight - 3);

  const openFile = useCallback(async (path: string) => {
    const result = await readFileSafe(path);
    setPreview({ path, result, scrollTop: 0, editable: isEditable(result) });
    setMode('PREVIEW');
  }, []);

  const startEdit = useCallback(
    async (path: string) => {
      let result = preview.path === path ? preview.result : null;
      if (!result) result = await readFileSafe(path);
      if (!isEditable(result)) {
        setMessage('Cannot edit: binary or too large');
        return;
      }
      setPreview({ path, result, scrollTop: 0, editable: true });
      dispatch({
        type: 'LOAD',
        path,
        lines: result.lines.slice(),
        eol: result.eol,
        trailingNewline: result.trailingNewline,
      });
      setPendingDiscard(false);
      setMessage('');
      setMode('EDIT');
    },
    [preview.path, preview.result, dispatch]
  );

  const save = useCallback(async () => {
    try {
      await writeFileLines(editor.path, editor.lines, editor.eol, editor.trailingNewline);
      dispatch({ type: 'MARK_SAVED' });
      setPreview((p) =>
        p.path === editor.path && p.result
          ? { ...p, result: { ...p.result, lines: editor.lines.slice() } }
          : p
      );
      setMessage('Saved');
    } catch (err) {
      setMessage(`Save failed: ${(err as Error).message}`);
    }
  }, [editor.path, editor.lines, editor.eol, editor.trailingNewline, dispatch]);

  const scrollPreview = useCallback((delta: number) => {
    setPreview((p) => {
      if (!p.result) return p;
      const maxTop = Math.max(0, p.result.lines.length - 1);
      return { ...p, scrollTop: Math.max(0, Math.min(p.scrollTop + delta, maxTop)) };
    });
  }, []);

  const scrollPreviewToRow = useCallback(
    (row: number) => {
      setPreview((p) => {
        if (!p.result) return p;
        const maxTop = Math.max(0, p.result.lines.length - 1);
        const target = Math.max(0, Math.min(row - Math.floor(previewRows / 2), maxTop));
        return { ...p, scrollTop: target };
      });
    },
    [previewRows]
  );

  const gotoMatch = useCallback(
    (index: number) => {
      if (matches.length === 0) return;
      const wrapped = ((index % matches.length) + matches.length) % matches.length;
      setCurrentMatch(wrapped);
      scrollPreviewToRow(matches[wrapped].row);
    },
    [matches, scrollPreviewToRow]
  );

  // ---- NAV mode ----
  useInput(
    (input, key) => {
      if (key.upArrow) tree.moveSelection(-1);
      else if (key.downArrow) tree.moveSelection(1);
      else if (key.pageDown) tree.moveSelection(10);
      else if (key.pageUp) tree.moveSelection(-10);
      else if (key.leftArrow) tree.collapseSelected();
      else if (key.rightArrow) void tree.expandSelected();
      else if (input === 'e') {
        const node = tree.selectedNode;
        if (node && !node.isDir) void startEdit(node.path);
      } else if (input === '!' || input === ':') {
        openCommand();
      } else if (input === 'g') {
        openGSearch();
      } else if (key.return) {
        const node = tree.selectedNode;
        if (node?.isDir) {
          if (node.expanded) tree.collapseSelected();
          else void tree.expandSelected();
        } else if (node) {
          void openFile(node.path);
        }
      } else if (key.tab) {
        if (preview.path) setMode('PREVIEW');
      }
    },
    { isActive: mode === 'NAV' }
  );

  // ---- PREVIEW mode ----
  useInput(
    (input, key) => {
      if (key.upArrow) scrollPreview(-1);
      else if (key.downArrow) scrollPreview(1);
      else if (key.pageDown) scrollPreview(previewRows);
      else if (key.pageUp) scrollPreview(-previewRows);
      else if (input === 'e') {
        if (preview.path) void startEdit(preview.path);
      } else if (input === '/') {
        if (preview.path) {
          setFindQuery('');
          setMatches([]);
          setMode('FIND');
        }
      } else if (input === '!' || input === ':') {
        openCommand();
      } else if (input === 'g') {
        openGSearch();
      } else if (key.tab || key.escape) setMode('NAV');
    },
    { isActive: mode === 'PREVIEW' }
  );

  // ---- GRESULTS mode: browse global search results ----
  useInput(
    (input, key) => {
      if (key.upArrow) setGSelected((s) => Math.max(0, s - 1));
      else if (key.downArrow) setGSelected((s) => Math.min(gHits.length - 1, s + 1));
      else if (key.pageDown) setGSelected((s) => Math.min(gHits.length - 1, s + 10));
      else if (key.pageUp) setGSelected((s) => Math.max(0, s - 10));
      else if (key.return) {
        const hit = gHits[gSelected];
        if (hit) void openHit(hit);
      } else if (key.escape) setMode('NAV');
    },
    { isActive: mode === 'GRESULTS' }
  );

  // ---- COMMAND mode: scroll output / close (active once output is shown) ----
  useInput(
    (input, key) => {
      const outRows = previewRows;
      if (key.upArrow) setCmdScroll((s) => Math.max(0, s - 1));
      else if (key.downArrow)
        setCmdScroll((s) => Math.max(0, Math.min(s + 1, Math.max(0, cmdOutput.length - 1))));
      else if (key.pageDown)
        setCmdScroll((s) => Math.max(0, Math.min(s + outRows, Math.max(0, cmdOutput.length - 1))));
      else if (key.pageUp) setCmdScroll((s) => Math.max(0, s - outRows));
      else if (key.escape) setMode('NAV');
    },
    { isActive: mode === 'COMMAND' && cmdPhase === 'output' }
  );

  // ---- FIND_NAV mode: cycle through matches ----
  useInput(
    (input, key) => {
      if (input === 'n') gotoMatch(currentMatch + 1);
      else if (input === 'N') gotoMatch(currentMatch - 1);
      else if (key.escape) {
        setMatches([]);
        setFindQuery('');
        setMode('PREVIEW');
      }
    },
    { isActive: mode === 'FIND_NAV' }
  );

  // ---- EDIT mode ----
  useInput(
    (input, key) => {
      if (key.ctrl && input === 's') {
        void save();
        return;
      }
      if (key.escape) {
        if (editor.dirty && !pendingDiscard) {
          setPendingDiscard(true);
          setMessage('Unsaved changes — Esc again to discard, ^S to save');
        } else {
          setPendingDiscard(false);
          setMessage('');
          setMode('PREVIEW');
        }
        return;
      }
      if (pendingDiscard) {
        setPendingDiscard(false);
        setMessage('');
      }
      if (key.upArrow) dispatch({ type: 'MOVE', dr: -1, dc: 0 });
      else if (key.downArrow) dispatch({ type: 'MOVE', dr: 1, dc: 0 });
      else if (key.leftArrow) dispatch({ type: 'MOVE', dr: 0, dc: -1 });
      else if (key.rightArrow) dispatch({ type: 'MOVE', dr: 0, dc: 1 });
      else if (key.pageDown) dispatch({ type: 'PAGE', rows: previewRows });
      else if (key.pageUp) dispatch({ type: 'PAGE', rows: -previewRows });
      else if (key.ctrl && input === 'a') dispatch({ type: 'MOVE_HOME' });
      else if (key.ctrl && input === 'e') dispatch({ type: 'MOVE_END' });
      else if (key.return) dispatch({ type: 'INSERT_NEWLINE' });
      else if (key.backspace) dispatch({ type: 'BACKSPACE' });
      else if (key.delete) dispatch({ type: 'DELETE' });
      else if (input && !key.ctrl && !key.meta) dispatch({ type: 'INSERT_TEXT', text: input });
    },
    { isActive: mode === 'EDIT' }
  );

  // ---- Global keys ----
  useInput((input, key) => {
    if (key.ctrl && input === 'c') exit();
    else if (input === 'q' && (mode === 'NAV' || mode === 'PREVIEW')) exit();
  });

  // FIND input handlers (passed to SingleLineInput).
  const onFindChange = useCallback(
    (value: string) => {
      setFindQuery(value);
      const found = findMatches(preview.result?.lines ?? [], value);
      setMatches(found);
    },
    [preview.result]
  );
  const onFindSubmit = useCallback(() => {
    if (matches.length === 0) {
      setMessage('No matches');
      setMode('PREVIEW');
      return;
    }
    const start = nextMatchFrom(matches, preview.scrollTop);
    setMode('FIND_NAV');
    gotoMatch(start);
  }, [matches, preview.scrollTop, gotoMatch]);
  const onFindCancel = useCallback(() => {
    setMatches([]);
    setFindQuery('');
    setMode('PREVIEW');
  }, []);

  // Command handlers.
  const openCommand = useCallback(() => {
    setCmdInput('');
    setCmdOutput([]);
    setCmdExit(null);
    setCmdScroll(0);
    setCmdTruncated(false);
    setCmdPhase('input');
    setMode('COMMAND');
  }, []);

  const runShell = useCallback(
    async (command: string) => {
      setCmdPhase('running');
      const result = await runCommand(command, startDir);
      setCmdOutput(result.output);
      setCmdExit(result.exitCode);
      setCmdTruncated(result.truncated);
      setCmdScroll(0);
      setCmdPhase('output');
      // The command may have changed the filesystem — refresh the tree.
      await tree.refresh();
    },
    [startDir, tree]
  );

  const onCmdSubmit = useCallback(
    (value: string) => {
      const cmd = value.trim();
      if (!cmd) {
        setMode('NAV');
        return;
      }
      void runShell(cmd);
    },
    [runShell]
  );
  const onCmdCancel = useCallback(() => setMode('NAV'), []);

  // Global search handlers.
  const openGSearch = useCallback(() => {
    setGQuery('');
    setGHits([]);
    setGSelected(0);
    setMode('GSEARCH');
  }, []);

  const onGSubmit = useCallback(
    (value: string) => {
      const q = value.trim();
      if (!q) {
        setMode('NAV');
        return;
      }
      setGRunning(true);
      setGSelected(0);
      setMode('GRESULTS');
      void globalSearch(q, startDir).then((outcome) => {
        setGHits(outcome.hits);
        setGEngine(outcome.engine);
        setGRunning(false);
      });
    },
    [startDir]
  );
  const onGCancel = useCallback(() => setMode('NAV'), []);

  // Open a search hit: load the file, scroll to and highlight the matched line.
  const openHit = useCallback(
    async (hit: SearchHit) => {
      const result = await readFileSafe(hit.file);
      const target = Math.max(0, hit.line - 1 - Math.floor(previewRows / 2));
      setPreview({ path: hit.file, result, scrollTop: target, editable: isEditable(result) });
      const found = findMatches(result.lines, gQuery);
      setMatches(found);
      setFindQuery(gQuery);
      // Select the first match on (or after) the hit line.
      const at = found.findIndex((m) => m.row >= hit.line - 1);
      setCurrentMatch(at >= 0 ? at : 0);
      setMode('FIND_NAV');
    },
    [gQuery, previewRows]
  );

  const dirty = mode === 'EDIT' && editor.dirty;
  const openPath = mode === 'EDIT' ? editor.path : preview.path;
  const showMatches = mode === 'FIND' || mode === 'FIND_NAV';

  return (
    <Box flexDirection="column" width={cols} height={rows}>
      <Box height={mainHeight}>
        <FileTree
          nodes={tree.visible}
          selectedIndex={tree.selectedIndex}
          focused={mode === 'NAV'}
          width={treeWidth}
          height={mainHeight}
        />
        {mode === 'COMMAND' ? (
          <CommandBar
            phase={cmdPhase}
            command={cmdInput}
            output={cmdOutput}
            exitCode={cmdExit}
            scrollTop={cmdScroll}
            truncated={cmdTruncated}
            width={rightWidth}
            height={mainHeight}
          />
        ) : mode === 'GSEARCH' || mode === 'GRESULTS' ? (
          <SearchPanel
            query={gQuery}
            hits={gHits}
            selected={gSelected}
            engine={gEngine}
            running={gRunning}
            cwd={startDir}
            width={rightWidth}
            height={mainHeight}
          />
        ) : mode === 'EDIT' ? (
          <Editor state={editor} focused width={rightWidth} height={mainHeight} />
        ) : (
          <Preview
            path={preview.path}
            lines={preview.result?.lines ?? []}
            scrollTop={preview.scrollTop}
            isBinary={preview.result?.isBinary ?? false}
            truncated={preview.result?.truncated ?? false}
            focused={mode === 'PREVIEW' || showMatches}
            width={rightWidth}
            height={mainHeight}
            matches={showMatches ? matches : undefined}
            currentMatch={mode === 'FIND_NAV' ? currentMatch : undefined}
          />
        )}
      </Box>
      {mode === 'FIND' ? (
        <SingleLineInput
          label={`/`}
          value={findQuery}
          onChange={onFindChange}
          onSubmit={onFindSubmit}
          onCancel={onFindCancel}
          isActive
        />
      ) : mode === 'COMMAND' && cmdPhase === 'input' ? (
        <SingleLineInput
          label={`${startDir} $ `}
          value={cmdInput}
          onChange={setCmdInput}
          onSubmit={onCmdSubmit}
          onCancel={onCmdCancel}
          isActive
          color="green"
        />
      ) : mode === 'GSEARCH' ? (
        <SingleLineInput
          label={`grep: `}
          value={gQuery}
          onChange={setGQuery}
          onSubmit={onGSubmit}
          onCancel={onGCancel}
          isActive
          color="yellow"
        />
      ) : null}
      <StatusBar
        mode={mode}
        cwd={startDir}
        openFilePath={openPath}
        dirty={dirty}
        message={
          mode === 'FIND_NAV' && matches.length > 0
            ? `${currentMatch + 1}/${matches.length} matches for "${findQuery}"`
            : message
        }
      />
    </Box>
  );
}
