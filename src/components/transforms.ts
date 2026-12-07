'use client';

import type { PlateEditor } from 'platejs/react';

import { insertCallout } from '@platejs/callout';
import { insertCodeBlock, toggleCodeBlock } from '@platejs/code-block';
import { insertDate } from '@platejs/date';
import { insertFootnote } from '@platejs/footnote';
import { insertColumnGroup, toggleColumnGroup } from '@platejs/layout';
import { triggerFloatingLink } from '@platejs/link/react';
import { insertEquation } from '@platejs/math';
import {
  insertAudioPlaceholder,
  insertFilePlaceholder,
  insertMedia,
  insertVideoPlaceholder,
} from '@platejs/media';
import { SuggestionPlugin } from '@platejs/suggestion/react';
import { TablePlugin } from '@platejs/table/react';
import { TogglePlugin } from '@platejs/toggle/react';
import { insertToc } from '@platejs/toc';
import {
  type NodeEntry,
  type Path,
  type TElement,
  KEYS,
  PathApi,
} from 'platejs';

const ACTION_THREE_COLUMNS = 'action_three_columns';
const ACTION_FOOTNOTE = 'action_footnote';

const insertList = (editor: PlateEditor, type: string) => {
  editor.tf.insertNodes(
    editor.api.create.block({
      indent: 1,
      listStyleType: type,
    }),
    { select: true }
  );
};

const createBlockquote = (editor: PlateEditor) => ({
  children: [editor.api.create.block({ type: KEYS.p })],
  type: KEYS.blockquote,
});

const selectBlockquoteStart = (editor: PlateEditor, path: Path) => {
  const start = editor.api.start(path.concat([0]));

  if (start) {
    editor.tf.select(start);
  }
};

const insertBlockMap: Record<
  string,
  (editor: PlateEditor, type: string) => void
> = {
  [KEYS.listTodo]: insertList,
  [KEYS.ol]: insertList,
  [KEYS.ul]: insertList,
  [ACTION_THREE_COLUMNS]: (editor) => {
    insertColumnGroup(editor, { columns: 3, select: true });

    // The cursor is left in the last column; columns are filled left to right.
    const group = editor.api.above({ match: { type: KEYS.columnGroup } });
    const start = group && editor.api.start(group[1]);

    if (start) {
      editor.tf.select(start);
    }
  },
  [KEYS.audio]: (editor) => insertAudioPlaceholder(editor, { select: true }),
  [KEYS.callout]: (editor) => insertCallout(editor, { select: true }),
  [KEYS.codeBlock]: (editor) => insertCodeBlock(editor, { select: true }),
  [KEYS.equation]: (editor) => insertEquation(editor, { select: true }),
  [KEYS.file]: (editor) => insertFilePlaceholder(editor, { select: true }),
  [KEYS.img]: (editor) =>
    insertMedia(editor, {
      select: true,
      type: KEYS.img,
    }),
  [KEYS.mediaEmbed]: (editor) =>
    insertMedia(editor, {
      select: true,
      type: KEYS.mediaEmbed,
    }),
  [KEYS.table]: (editor) =>
    editor.getTransforms(TablePlugin).insert.table({}, { select: true }),
  [KEYS.toggle]: (editor) => {
    const block = editor.api.block();

    if (!block) return;

    const insertPath = PathApi.next(block[1]);
    const toggleNode = editor.api.create.block({ type: KEYS.toggle });

    editor.tf.insertNodes(toggleNode, { at: insertPath });

    const insertedToggle = editor.api.node<TElement>(insertPath)?.[0];
    const toggleId = (insertedToggle?.id ?? toggleNode.id) as string | undefined;

    if (toggleId) {
      editor.getApi(TogglePlugin).toggle.toggleIds([toggleId], true);
    }

    const start = editor.api.start(insertPath);

    if (start) {
      editor.tf.select(start);
      editor.tf.focus();
    }
  },
  [KEYS.toc]: (editor) => insertToc(editor, { select: true }),
  [KEYS.video]: (editor) => insertVideoPlaceholder(editor, { select: true }),
};

const insertInlineMap: Record<
  string,
  (editor: PlateEditor, type: string) => void
> = {
  [KEYS.date]: (editor) => insertDate(editor, { select: true }),
  [ACTION_FOOTNOTE]: (editor) => insertFootnote(editor, { select: true }),
  [KEYS.link]: (editor) => triggerFloatingLink(editor, { focused: true }),
};

// A divider is a void block: nothing can be typed in it, so a paragraph is added
// below and the cursor goes there. An empty block under the cursor is replaced.
const insertDivider = (editor: PlateEditor, [node, path]: NodeEntry<TElement>) => {
  const isReplaced = editor.api.isEmpty(node) && !editor.api.isVoid(node);
  const insertPath = PathApi.next(path);

  editor.tf.insertNodes(
    [
      editor.api.create.block({ type: KEYS.hr }),
      editor.api.create.block({ type: KEYS.p }),
    ],
    { at: insertPath }
  );

  let paragraphPath = PathApi.next(insertPath);

  if (isReplaced) {
    editor.getApi(SuggestionPlugin).suggestion.withoutSuggestions(() => {
      editor.tf.removeNodes({ at: path });
    });
    paragraphPath = insertPath;
  }

  const start = editor.api.start(paragraphPath);

  if (start) {
    editor.tf.select(start);
  }
};

type InsertBlockOptions = {
  upsert?: boolean;
};

export const insertBlock = (
  editor: PlateEditor,
  type: string,
  options: InsertBlockOptions = {}
) => {
  const { upsert = false } = options;

  editor.tf.withoutNormalizing(() => {
    const block = editor.api.block();

    if (!block) return;

    const [currentNode, path] = block;
    const isCurrentBlockEmpty = editor.api.isEmpty(currentNode);
    const currentBlockType = getBlockType(currentNode);

    const isSameBlockType = type === currentBlockType;

    if (upsert && isCurrentBlockEmpty && isSameBlockType) {
      return;
    }

    if (type === KEYS.hr) {
      insertDivider(editor, block as NodeEntry<TElement>);

      return;
    }

    if (type === KEYS.blockquote) {
      const insertPath = PathApi.next(path);

      editor.tf.insertNodes(createBlockquote(editor), { at: insertPath });

      if (!isSameBlockType && isCurrentBlockEmpty) {
        editor.getApi(SuggestionPlugin).suggestion.withoutSuggestions(() => {
          editor.tf.removeNodes({ at: path });
        });
      }

      selectBlockquoteStart(
        editor,
        isCurrentBlockEmpty && !isSameBlockType ? path : insertPath
      );

      return;
    }
    if (type in insertBlockMap) {
      insertBlockMap[type](editor, type);
    } else {
      const insertPath = PathApi.next(path);
      editor.tf.insertNodes(editor.api.create.block({ type }), {
        at: insertPath,
      });
      const start = editor.api.start(insertPath);

      if (start) {
        editor.tf.select(start);
      }
    }

    if (!isSameBlockType) {
      editor.getApi(SuggestionPlugin).suggestion.withoutSuggestions(() => {
        editor.tf.removeNodes({ previousEmptyBlock: true });
      });
    }
  });
};

export const insertInlineElement = (editor: PlateEditor, type: string) => {
  if (insertInlineMap[type]) {
    insertInlineMap[type](editor, type);
  }
};

const setList = (
  editor: PlateEditor,
  type: string,
  entry: NodeEntry<TElement>
) => {
  editor.tf.setNodes(
    editor.api.create.block({
      indent: 1,
      listStyleType: type,
    }),
    {
      at: entry[1],
    }
  );
};

const setBlockMap: Record<
  string,
  (editor: PlateEditor, type: string, entry: NodeEntry<TElement>) => void
> = {
  [KEYS.listTodo]: setList,
  [KEYS.ol]: setList,
  [KEYS.ul]: setList,
  [ACTION_THREE_COLUMNS]: (editor) => toggleColumnGroup(editor, { columns: 3 }),
  [KEYS.codeBlock]: (editor) => toggleCodeBlock(editor),
};

export const setBlockType = (
  editor: PlateEditor,
  type: string,
  { at }: { at?: Path } = {}
) => {
  editor.tf.withoutNormalizing(() => {
    const toggleIdsToOpen = new Set<string>();

    if (type === KEYS.blockquote) {
      const target = at ?? editor.selection;

      if (!target || editor.api.some({ at: target, match: { type } })) {
        return;
      }

      editor.tf.toggleBlock(type, {
        ...(at ? { at } : {}),
        wrap: true,
      });

      return;
    }

    const setEntry = (entry: NodeEntry<TElement>) => {
      const [node, path] = entry;

      // A selected divider stays a divider: changing its type would erase the line.
      if (node.type === KEYS.hr) return;

      if (node[KEYS.listType]) {
        editor.tf.unsetNodes([KEYS.listType, 'indent'], { at: path });
      }
      if (type in setBlockMap) {
        setBlockMap[type](editor, type, entry);

        if (type === KEYS.toggle && node.id) {
          toggleIdsToOpen.add(node.id as string);
        }

        return;
      }
      if (node.type !== type) {
        editor.tf.setNodes({ type }, { at: path });
      }

      if (type === KEYS.toggle && node.id) {
        toggleIdsToOpen.add(node.id as string);
      }
    };

    if (at) {
      const entry = editor.api.node<TElement>(at);

      if (entry) {
        setEntry(entry);

        return;
      }
    }

    const entries = editor.api.blocks({ mode: 'lowest' });

    entries.forEach((entry) => {
      setEntry(entry);
    });

    if (type === KEYS.toggle && toggleIdsToOpen.size > 0) {
      editor
        .getApi(TogglePlugin)
        .toggle.toggleIds(Array.from(toggleIdsToOpen), true);
      editor.tf.collapse();
      editor.tf.focus();
    }
  });
};

export const getBlockType = (block: TElement) => {
  if (block[KEYS.listType]) {
    if (block[KEYS.listType] === KEYS.ol) {
      return KEYS.ol;
    }
    if (block[KEYS.listType] === KEYS.listTodo) {
      return KEYS.listTodo;
    }
    return KEYS.ul;
  }

  return block.type;
};
