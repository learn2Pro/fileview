// File tree model: lazy expand/collapse, a flattened visible list, selection
// tracked by path, and refresh-from-disk that preserves expansion + selection.
//
// The tree is held in a mutable ref (cheap in-place updates for large trees);
// a version counter triggers re-renders, and the flattened list is recomputed
// from the ref each render.
import { useCallback, useMemo, useRef, useState } from 'react';
import { basename } from 'node:path';
import { readDir } from '../lib/fs.js';
import type { FileNode } from '../types.js';

function makeNode(path: string, name: string, isDir: boolean, depth: number): FileNode {
  return { path, name, isDir, depth, expanded: false, childrenLoaded: false, children: [] };
}

async function loadChildren(node: FileNode): Promise<void> {
  const entries = await readDir(node.path);
  node.children = entries.map((e) => makeNode(e.path, e.name, e.isDir, node.depth + 1));
  node.childrenLoaded = true;
}

// Depth-first walk of expanded nodes into a flat list (root's children only;
// the root itself is not shown as a row).
function flatten(root: FileNode): FileNode[] {
  const out: FileNode[] = [];
  const visit = (n: FileNode) => {
    for (const c of n.children) {
      out.push(c);
      if (c.isDir && c.expanded) visit(c);
    }
  };
  visit(root);
  return out;
}

// Find a node by path within the loaded tree.
function findByPath(root: FileNode, path: string): FileNode | null {
  if (root.path === path) return root;
  for (const c of root.children) {
    const hit = findByPath(c, path);
    if (hit) return hit;
  }
  return null;
}

export interface FileTreeApi {
  visible: FileNode[];
  selectedIndex: number;
  selectedNode: FileNode | null;
  ready: boolean;
  moveSelection: (delta: number) => void;
  selectIndex: (index: number) => void;
  /** Expand a dir (loading children if needed), or open is left to the caller. */
  expandSelected: () => Promise<void>;
  collapseSelected: () => void;
  /** Re-read all currently-expanded directories from disk. */
  refresh: () => Promise<void>;
  /** Ensure the tree is loaded for the root; call once on mount. */
  init: () => Promise<void>;
}

export function useFileTree(rootPath: string): FileTreeApi {
  const rootRef = useRef<FileNode>(makeNode(rootPath, basename(rootPath) || rootPath, true, -1));
  const [version, setVersion] = useState(0);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const bump = useCallback(() => setVersion((v) => v + 1), []);

  const visible = useMemo(() => flatten(rootRef.current), [version]);

  const selectedIndex = useMemo(() => {
    if (!selectedPath) return visible.length > 0 ? 0 : -1;
    const idx = visible.findIndex((n) => n.path === selectedPath);
    return idx >= 0 ? idx : visible.length > 0 ? 0 : -1;
  }, [visible, selectedPath]);

  const selectedNode = selectedIndex >= 0 ? visible[selectedIndex] ?? null : null;

  const init = useCallback(async () => {
    const root = rootRef.current;
    root.expanded = true;
    if (!root.childrenLoaded) await loadChildren(root);
    setReady(true);
    if (root.children.length > 0) setSelectedPath(root.children[0].path);
    bump();
  }, [bump]);

  const selectIndex = useCallback(
    (index: number) => {
      const clamped = Math.max(0, Math.min(index, visible.length - 1));
      const node = visible[clamped];
      if (node) setSelectedPath(node.path);
    },
    [visible]
  );

  const moveSelection = useCallback(
    (delta: number) => {
      if (visible.length === 0) return;
      const next = Math.max(0, Math.min(selectedIndex + delta, visible.length - 1));
      const node = visible[next];
      if (node) setSelectedPath(node.path);
    },
    [visible, selectedIndex]
  );

  const expandSelected = useCallback(async () => {
    const node = selectedNode;
    if (!node || !node.isDir) return;
    if (!node.expanded) {
      if (!node.childrenLoaded) await loadChildren(node);
      node.expanded = true;
      bump();
    }
  }, [selectedNode, bump]);

  const collapseSelected = useCallback(() => {
    const node = selectedNode;
    if (!node) return;
    if (node.isDir && node.expanded) {
      node.expanded = false;
      bump();
    } else if (node.depth > 0) {
      // Jump to parent: find the nearest ancestor in the visible list.
      const idx = selectedIndex;
      for (let i = idx - 1; i >= 0; i--) {
        if (visible[i].depth < node.depth) {
          setSelectedPath(visible[i].path);
          break;
        }
      }
    }
  }, [selectedNode, selectedIndex, visible, bump]);

  // Re-read expanded directories, preserving which paths are expanded.
  const refresh = useCallback(async () => {
    const reload = async (node: FileNode) => {
      if (!node.expanded) return;
      const wasExpanded = new Set(
        node.children.filter((c) => c.isDir && c.expanded).map((c) => c.path)
      );
      await loadChildren(node);
      node.expanded = true;
      for (const c of node.children) {
        if (c.isDir && wasExpanded.has(c.path)) {
          await loadChildren(c);
          c.expanded = true;
          await reload(c);
        }
      }
    };
    await reload(rootRef.current);
    bump();
  }, [bump]);

  return {
    visible,
    selectedIndex,
    selectedNode,
    ready,
    moveSelection,
    selectIndex,
    expandSelected,
    collapseSelected,
    refresh,
    init,
  };
}
