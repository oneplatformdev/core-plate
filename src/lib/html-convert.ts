import {
  createSlateEditor,
  getEditorPlugin,
  getInjectedPlugins,
  HtmlPlugin,
  normalizeDescendantsToDocumentFragment,
  type AnyEditorPlugin,
  type Descendant,
  type TElement,
  type TText,
  type Value,
} from 'platejs';

import { BaseEditorKit } from '@/components/editor-base-kit';

/* -------------------------------------------------------------------------- */
/*  HTML → editor value                                                       */
/* -------------------------------------------------------------------------- */

const createEmptyValue = (): Value => [{ children: [{ text: '' }], type: 'p' }];

type ParserFn = (ctx: Record<string, unknown>) => unknown;
type ParserLike = {
  deserialize?: ParserFn;
  transformData?: ParserFn;
  transformFragment?: ParserFn;
};

/**
 * Convert an HTML string (e.g. a description stored by a legacy editor) into a
 * Plate editor value.
 *
 * Runs the same pipeline Plate uses when HTML is pasted (`transformData` →
 * `deserialize` → `transformFragment`), so `<ul>/<ol>` lists, alignment and
 * marks survive. Inline-only HTML is wrapped into paragraphs. Empty input
 * returns a single empty paragraph.
 *
 * Browser only: relies on `DOMParser`.
 */
export function htmlToEditorValue(html: string | null | undefined): Value {
  if (!html?.trim()) return createEmptyValue();

  const editor = createSlateEditor({ plugins: BaseEditorKit });
  const htmlPlugin = editor.getPlugin(HtmlPlugin) as AnyEditorPlugin;
  const plugins = getInjectedPlugins(editor, htmlPlugin);
  const base = { dataTransfer: undefined, mimeType: 'text/html' };
  const ctxFor = (p: Partial<AnyEditorPlugin>) =>
    ({ ...getEditorPlugin(editor, p as AnyEditorPlugin), ...base }) as Record<
      string,
      unknown
    >;

  let data: string = html;
  for (const p of plugins) {
    const transform = (p.parser as ParserLike | undefined)?.transformData;
    if (transform) data = transform({ ...ctxFor(p), data }) as string;
  }

  const deserialize = (htmlPlugin.parser as ParserLike | undefined)?.deserialize;
  let fragment = (deserialize?.({ ...ctxFor(htmlPlugin), data }) ??
    []) as Descendant[];

  for (const p of plugins) {
    const transform = (p.parser as ParserLike | undefined)?.transformFragment;
    if (transform) {
      fragment = transform({ ...ctxFor(p), data, fragment }) as Descendant[];
    }
  }

  const value = normalizeDescendantsToDocumentFragment(editor, {
    descendants: liftNestedBlocks(fragment),
  }) as Value;

  return value.length > 0 ? value : createEmptyValue();
}

/** Text blocks that must contain only text/inline children in Plate. */
const TEXT_BLOCK_TYPES = new Set([
  'blockquote',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'p',
]);

const INLINE_TYPES = new Set(['a', 'date', 'inline_equation', 'mention']);

/**
 * The HTML deserializer can produce text blocks with block children (e.g.
 * `<p>` holding an `<img>`). Slate's default normalization would drop part of
 * that content, so split such blocks: runs of inline content stay in a block
 * of the original type/props, block children are lifted next to them.
 */
function liftNestedBlocks(nodes: Descendant[]): Descendant[] {
  const result: Descendant[] = [];

  for (const node of nodes) {
    if (isText(node)) {
      result.push(node);
      continue;
    }

    const el = node as El;
    const children = el.children as Descendant[];

    if (!TEXT_BLOCK_TYPES.has(el.type)) {
      result.push({ ...el, children: liftNestedBlocks(children) } as El);
      continue;
    }

    const isBlock = (child: Descendant) =>
      !isText(child) && !INLINE_TYPES.has((child as El).type);

    if (!children.some(isBlock)) {
      result.push(el);
      continue;
    }

    let run: Descendant[] = [];
    const flushRun = () => {
      if (run.some((c) => !isText(c) || c.text.trim() !== '')) {
        result.push({ ...el, children: run } as El);
      }
      run = [];
    };

    for (const child of children) {
      if (isBlock(child)) {
        flushRun();
        result.push(...liftNestedBlocks([child]));
      } else {
        run.push(child);
      }
    }
    flushRun();
  }

  return result;
}

/* -------------------------------------------------------------------------- */
/*  Editor value → HTML                                                       */
/* -------------------------------------------------------------------------- */

/**
 * Convert a Plate editor value into plain semantic HTML (`<p>`, `<h2>`,
 * `<ul><li>`, `<strong>`, `<a>`, `<table>` …) without Plate class names or
 * data attributes, so it can be stored and rendered outside of Plate (e.g. on
 * a storefront). Only `http(s)`, `mailto:`, `tel:` and relative URLs are kept
 * in `href`/`src`. An empty document returns an empty string.
 */
export function editorValueToHtml(value: Value | null | undefined): string {
  if (!value || isEmptyValue(value)) return '';

  return serializeBlocks(value);
}

type El = TElement & Record<string, unknown>;
type Txt = TText & Record<string, unknown>;

const BLOCK_TAGS: Record<string, string> = {
  blockquote: 'blockquote',
  h1: 'h1',
  h2: 'h2',
  h3: 'h3',
  h4: 'h4',
  h5: 'h5',
  h6: 'h6',
  p: 'p',
};

const ORDERED_LIST_STYLES = new Set([
  'decimal',
  'decimal-leading-zero',
  'lower-alpha',
  'lower-greek',
  'lower-latin',
  'lower-roman',
  'upper-alpha',
  'upper-latin',
  'upper-roman',
]);

const INDENT_PX = 24;

function isText(node: Descendant): node is Txt {
  return typeof (node as TText).text === 'string';
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function safeUrl(url: unknown): string | undefined {
  if (typeof url !== 'string') return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  if (/^(https?:|mailto:|tel:)/i.test(trimmed)) return trimmed;
  // Relative URLs and anchors; reject any other scheme (javascript:, data: …)
  if (/^[a-z][a-z\d+.-]*:/i.test(trimmed)) return undefined;
  return trimmed;
}

function safeCssValue(value: unknown): string | undefined {
  if (typeof value !== 'string' && typeof value !== 'number') return undefined;
  const str = String(value).trim();
  return str && /^[#\w\s.,%()'"-]+$/.test(str) && !/url\s*\(/i.test(str)
    ? str
    : undefined;
}

function styleAttr(styles: Record<string, unknown>): string {
  const css = Object.entries(styles)
    .map(([prop, raw]) => {
      const val = safeCssValue(raw);
      return val ? `${prop}:${val}` : '';
    })
    .filter(Boolean)
    .join(';');
  return css ? ` style="${escapeHtml(css)}"` : '';
}

function blockStyles(node: El, { withIndent = true } = {}) {
  const indent = Number(node.indent) || 0;
  return {
    'line-height': node.lineHeight,
    'margin-left':
      withIndent && indent > 0 ? `${indent * INDENT_PX}px` : undefined,
    'text-align':
      typeof node.align === 'string' && node.align !== 'left'
        ? node.align
        : undefined,
  };
}

function serializeText(node: Txt): string {
  let html = escapeHtml(node.text).replace(/\n/g, '<br>');
  if (!html) return '';

  if (node.code) html = `<code>${html}</code>`;
  if (node.subscript) html = `<sub>${html}</sub>`;
  if (node.superscript) html = `<sup>${html}</sup>`;
  if (node.strikethrough) html = `<s>${html}</s>`;
  if (node.underline) html = `<u>${html}</u>`;
  if (node.italic) html = `<em>${html}</em>`;
  if (node.bold) html = `<strong>${html}</strong>`;
  if (node.highlight) html = `<mark>${html}</mark>`;

  const style = styleAttr({
    'background-color': node.backgroundColor,
    color: node.color,
    'font-family': node.fontFamily,
    'font-size': node.fontSize,
    'font-weight': node.fontWeight,
  });
  return style ? `<span${style}>${html}</span>` : html;
}

function serializeInlines(children: Descendant[]): string {
  return children.map((child) => serializeInline(child)).join('');
}

function serializeInline(node: Descendant): string {
  if (isText(node)) return serializeText(node);

  const el = node as El;
  const inner = serializeInlines(el.children);

  switch (el.type) {
    case 'a': {
      const href = safeUrl(el.url);
      if (!href) return inner;
      const target =
        el.target === '_blank'
          ? ' target="_blank" rel="noopener noreferrer"'
          : '';
      return `<a href="${escapeHtml(href)}"${target}>${inner}</a>`;
    }
    case 'mention':
      return escapeHtml(`@${String(el.value ?? '')}`);
    case 'inline_equation':
      return escapeHtml(String(el.texExpression ?? ''));
    case 'date':
      return escapeHtml(String(el.date ?? ''));
    default:
      return inner;
  }
}

function hasBlockChildren(el: El): boolean {
  return el.children.some(
    (child) => !isText(child) && !INLINE_TYPES.has((child as El).type)
  );
}

function serializeBlocks(nodes: Descendant[]): string {
  let html = '';
  let i = 0;

  while (i < nodes.length) {
    const node = nodes[i];
    if (!isText(node) && (node as El).listStyleType) {
      let j = i;
      while (
        j < nodes.length &&
        !isText(nodes[j]) &&
        (nodes[j] as El).listStyleType
      ) {
        j++;
      }
      html += serializeList(nodes.slice(i, j) as El[]);
      i = j;
      continue;
    }

    html += serializeBlock(node);
    i++;
  }

  return html;
}

function serializeList(items: El[]): string {
  let html = '';
  const stack: { indent: number; tag: string }[] = [];

  for (const item of items) {
    const indent = Number(item.indent) || 1;
    const tag = ORDERED_LIST_STYLES.has(String(item.listStyleType))
      ? 'ol'
      : 'ul';

    while (
      stack.length > 0 &&
      (stack[stack.length - 1].indent > indent ||
        (stack[stack.length - 1].indent === indent &&
          stack[stack.length - 1].tag !== tag))
    ) {
      html += `</li></${stack.pop()!.tag}>`;
    }

    if (stack.length > 0 && stack[stack.length - 1].indent === indent) {
      html += '</li><li>';
    } else {
      const start = Number(item.listStart);
      const startAttr = tag === 'ol' && start > 1 ? ` start="${start}"` : '';
      const listStyle =
        item.listStyleType !== 'disc' && item.listStyleType !== 'decimal'
          ? styleAttr({ 'list-style-type': item.listStyleType })
          : '';
      html += `<${tag}${startAttr}${listStyle}><li>`;
      stack.push({ indent, tag });
    }

    html += serializeListItemContent(item);
  }

  while (stack.length > 0) html += `</li></${stack.pop()!.tag}>`;

  return html;
}

function serializeListItemContent(item: El): string {
  const inner = serializeInlines(item.children);
  const style = styleAttr(blockStyles(item, { withIndent: false }));
  const tag = BLOCK_TAGS[item.type];

  if (tag && tag !== 'p') return `<${tag}${style}>${inner}</${tag}>`;
  return style ? `<span${style}>${inner}</span>` : inner;
}

function serializeBlock(node: Descendant): string {
  if (isText(node)) {
    const inner = serializeText(node);
    return inner ? `<p>${inner}</p>` : '';
  }

  const el = node as El;
  const style = styleAttr(blockStyles(el));
  const tag = BLOCK_TAGS[el.type];

  if (tag) {
    // A text block must not wrap other blocks (<p><p> is invalid HTML).
    if (hasBlockChildren(el)) return serializeBlocks(el.children);
    return `<${tag}${style}>${serializeInlines(el.children)}</${tag}>`;
  }

  switch (el.type) {
    case 'hr':
      return '<hr>';

    case 'code_block': {
      const code = el.children
        .map((line) =>
          isText(line)
            ? line.text
            : (line as El).children
                .map((t) => (isText(t) ? t.text : ''))
                .join('')
        )
        .join('\n');
      return `<pre><code>${escapeHtml(code)}</code></pre>`;
    }

    case 'img': {
      const src = safeUrl(el.url);
      if (!src) return '';
      const caption = Array.isArray(el.caption)
        ? serializeInlines(el.caption as Descendant[])
        : '';
      const alt = escapeHtml(
        typeof el.alt === 'string' ? el.alt : caption.replace(/<[^>]*>/g, '')
      );
      const width =
        typeof el.width === 'number' ? ` width="${Math.round(el.width)}"` : '';
      const img = `<img src="${escapeHtml(src)}" alt="${alt}"${width}>`;
      return caption
        ? `<figure${style}>${img}<figcaption>${caption}</figcaption></figure>`
        : `<p${style}>${img}</p>`;
    }

    case 'video':
    case 'audio': {
      const src = safeUrl(el.url);
      return src
        ? `<${el.type} src="${escapeHtml(src)}" controls></${el.type}>`
        : '';
    }

    case 'file':
    case 'media_embed': {
      const href = safeUrl(el.url);
      if (!href) return '';
      const label = escapeHtml(String(el.name ?? href));
      return `<p><a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${label}</a></p>`;
    }

    case 'table':
      return `<table><tbody>${serializeBlocks(el.children)}</tbody></table>`;

    case 'tr':
      return `<tr>${serializeBlocks(el.children)}</tr>`;

    case 'td':
    case 'th': {
      const colSpan = Number(el.colSpan) > 1 ? ` colspan="${el.colSpan}"` : '';
      const rowSpan = Number(el.rowSpan) > 1 ? ` rowspan="${el.rowSpan}"` : '';
      return `<${el.type}${colSpan}${rowSpan}>${serializeBlocks(el.children)}</${el.type}>`;
    }

    case 'equation':
      return `<p>${escapeHtml(String(el.texExpression ?? ''))}</p>`;

    case 'toc':
      return '';

    default: {
      // column_group / column / callout / toggle and anything unknown:
      // keep the content, drop the editor-specific wrapper semantics.
      const inner = hasBlockChildren(el)
        ? serializeBlocks(el.children)
        : serializeInlines(el.children);
      if (!inner) return '';
      return hasBlockChildren(el)
        ? `<div${style}>${inner}</div>`
        : `<p${style}>${inner}</p>`;
    }
  }
}

function isEmptyValue(value: Value): boolean {
  if (value.length === 0) return true;
  if (value.length > 1) return false;

  const [node] = value;
  const children = node.children as { text?: string }[] | undefined;

  return (
    node.type === 'p' &&
    !node.listStyleType &&
    !!children &&
    children.length === 1 &&
    children[0].text === ''
  );
}
