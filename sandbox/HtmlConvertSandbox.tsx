import { useEffect, useMemo, useState } from 'react';

import type { Value } from 'platejs';

import {
  PlateEditor,
  editorValueToHtml,
  htmlToEditorValue,
} from '@oneplatformdev/plate';

// Typical output of the admin's legacy draft-js editor (draftjs-to-html).
const LEGACY_HTML = `<p><strong>Опис товару</strong> з <em>курсивом</em>, <u>підкресленням</u> і <a href="https://example.com" target="_blank">посиланням</a>.</p>
<h2>Характеристики</h2>
<ul>
<li>Пункт один</li>
<li>Пункт <strong>два</strong></li>
</ul>
<ol>
<li>Перший</li>
<li>Другий</li>
</ol>
<p style="text-align:center;">Текст по центру</p>
<blockquote>Цитата</blockquote>
<ul>
<li>Рівень 1
<ul><li>Вкладений</li></ul>
</li>
<li>Знову рівень 1</li>
</ul>
<p><a href="javascript:alert(1)">небезпечне посилання</a> <img src="x" onerror="alert(1)"></p>
<p></p>
Текст без обгортки`;

type Props = { onBack: () => void };

export function HtmlConvertSandbox({ onBack }: Props) {
  const [source, setSource] = useState(LEGACY_HTML);
  const [revision, setRevision] = useState(0);
  const initialValue = useMemo(() => htmlToEditorValue(source), [revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const [value, setValue] = useState<Value>(initialValue);
  const html = useMemo(() => editorValueToHtml(value), [value]);

  useEffect(() => setValue(initialValue), [initialValue]);

  const box = {
    border: '1px solid #d4d4d8',
    borderRadius: 8,
    padding: 8,
    fontFamily: 'monospace',
    fontSize: 12,
    width: '100%',
  } as const;

  return (
    <div style={{ padding: 16, display: 'grid', gap: 12 }}>
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" onClick={onBack}>
          ← Back
        </button>
        <button type="button" onClick={() => setRevision((r) => r + 1)}>
          HTML → editor
        </button>
      </div>

      <label>
        Input HTML
        <textarea
          rows={10}
          style={box}
          value={source}
          onChange={(e) => setSource(e.target.value)}
        />
      </label>

      <PlateEditor
        key={revision}
        initialValue={initialValue}
        onChangeDebounceMs={0}
        onChangeValues={setValue}
      />

      <label>
        editorValueToHtml(value)
        <textarea readOnly rows={10} style={box} value={html} />
      </label>

      <div>
        Rendered output (as a storefront would show it):
        <div
          style={{ ...box, fontFamily: 'inherit', fontSize: 14 }}
          dangerouslySetInnerHTML={{ __html: html }}
        />
      </div>
    </div>
  );
}
