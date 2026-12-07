'use client';

import {
  TableCellHeaderPlugin,
  TableCellPlugin,
  TablePlugin,
  TableRowPlugin,
} from '@platejs/table/react';
import { createPlatePlugin } from 'platejs/react';
import { KEYS, PathApi } from 'platejs';
import type { Descendant, Path } from 'platejs';

import {
  TableCellElement,
  TableCellHeaderElement,
  TableElement,
  TableRowElement,
} from '@/components/ui/table-node';

const isElementNode = (node: unknown): node is { type?: string; children: unknown[] } =>
  typeof node === 'object' && node !== null && Array.isArray((node as { children?: unknown }).children);

// Any node tree we insert can come from a paste handler, drag-drop, or undo
// history — not just our own google-docs-paste-kit. If a <table> or <tr> ever
// ends up with a non-element child (e.g. a stray whitespace text node hoisted
// out of <tbody> by some HTML deserializer), `computeCellIndices` in
// @platejs/table crashes with "row.children is not iterable" because it
// assumes every table child is a row and every row child is a cell. Strip
// anything that doesn't fit that shape before it ever reaches the document,
// so a malformed paste degrades (loses the offending row/cell) instead of
// crashing the whole editor.
const sanitizeTableNodes = (nodes: unknown[]): unknown[] => {
  const cellTypes: string[] = [KEYS.td, KEYS.th];

  // `requiredTypes` is only set when filtering the direct children of a
  // <table> or <tr>, where every child MUST be an element of a specific
  // type. Everywhere else (paragraphs, cells, list items, ...) children are
  // a normal mix of elements and Text leaves and must pass through as-is —
  // only recursing into the elements among them to catch nested tables.
  const sanitizeChildren = (list: unknown[], requiredTypes?: string[]): unknown[] =>
    list.reduce<unknown[]>((acc, node) => {
      if (requiredTypes) {
        if (!isElementNode(node) || !requiredTypes.includes(node.type as string)) return acc;
        acc.push(sanitizeNode(node));
        return acc;
      }

      acc.push(isElementNode(node) ? sanitizeNode(node) : node);
      return acc;
    }, []);

  const sanitizeNode = (node: { type?: string; children: unknown[] }) => {
    if (node.type === KEYS.table) {
      return { ...node, children: sanitizeChildren(node.children, [KEYS.tr]) };
    }
    if (node.type === KEYS.tr) {
      return { ...node, children: sanitizeChildren(node.children, cellTypes) };
    }
    return { ...node, children: sanitizeChildren(node.children) };
  };

  return sanitizeChildren(nodes);
};

export const TableKit = [
  TablePlugin.withComponent(TableElement),
  TableRowPlugin.withComponent(TableRowElement),
  TableCellPlugin.withComponent(TableCellElement),
  TableCellHeaderPlugin.withComponent(TableCellHeaderElement),
].map((plugin) =>
  plugin.key === KEYS.table
    ? plugin.overrideEditor(({ tf: { insertFragment } }) => ({
        transforms: {
          insertFragment(fragment: Descendant[], options?: unknown) {
            (insertFragment as (f: Descendant[], o?: unknown) => void)(
              sanitizeTableNodes(fragment) as Descendant[],
              options,
            );
          },
        },
      }))
    : plugin,
);

// Tab / Shift+Tab move between cells. The indent plugin handles Tab for the paragraph in the cell
// first, so this plugin has to sit after it in the kit order (outermost override).
export const TableTabPlugin = createPlatePlugin({ key: 'tableTab' }).overrideEditor(
  ({ editor, tf: { tab } }) => ({
    transforms: {
      tab(options: { reverse: boolean }) {
        const cell = editor.api.above({
          match: { type: [KEYS.td, KEYS.th] },
        });

        if (!cell) return tab(options);

        const [, cellPath] = cell;
        const rowPath = PathApi.parent(cellPath);
        let targetPath: Path | undefined;

        if (options.reverse) {
          if (PathApi.hasPrevious(cellPath)) {
            targetPath = PathApi.previous(cellPath);
          } else if (PathApi.hasPrevious(rowPath)) {
            const previousRow = editor.api.node(PathApi.previous(rowPath)!);
            const cells = (previousRow?.[0] as { children?: unknown[] } | undefined)
              ?.children;

            if (previousRow && cells?.length) {
              targetPath = [...previousRow[1], cells.length - 1];
            }
          }
        } else if (editor.api.node(PathApi.next(cellPath))) {
          targetPath = PathApi.next(cellPath);
        } else {
          const nextRow = editor.api.node(PathApi.next(rowPath));

          if (nextRow) targetPath = [...nextRow[1], 0];
        }

        // The first / last cell of the table: stay put, never indent the paragraph.
        if (targetPath) editor.tf.select(targetPath);

        return true;
      },
    },
  })
);

export const TableTabKit = [TableTabPlugin];
