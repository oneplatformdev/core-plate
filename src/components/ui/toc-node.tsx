'use client';

import * as React from 'react';

import type { PlateElementProps } from 'platejs/react';

import { useTocElement, useTocElementState } from '@platejs/toc/react';
import { cva } from 'class-variance-authority';
import { NodeApi } from 'platejs';
import { PlateElement, useEditorRef } from 'platejs/react';

import { Button } from '@/components/ui/button';
import { usePlateI18n } from '@/i18n/provider';

const headingItemVariants = cva(
  'block h-auto w-full cursor-pointer truncate rounded-none px-0.5 py-1.5 text-left font-medium underline decoration-[0.5px] underline-offset-4',
  {
    variants: {
      active: {
        false: 'text-muted-foreground hover:bg-accent hover:text-foreground',
        true: 'bg-accent text-foreground decoration-foreground',
      },
      depth: {
        1: 'pl-0.5',
        2: 'pl-[26px]',
        3: 'pl-[50px]',
        4: 'pl-[74px]',
        5: 'pl-[98px]',
        6: 'pl-[122px]',
      },
    },
  }
);

// The page may scroll in a container of the host app, not in the one the toc plugin knows (its own
// container or the window): the heading itself is scrolled into view, whatever scrolls.
const SCROLL_MARGIN_TOP = '72px';

export function TocElement(props: PlateElementProps) {
  const { t } = usePlateI18n();
  const editor = useEditorRef();
  const state = useTocElementState();
  const { props: btnProps } = useTocElement(state);
  const { activeContentId, headingList } = state;

  return (
    <PlateElement {...props} className="mb-1 p-0">
      <div contentEditable={false}>
        {headingList.length > 0 ? (
          headingList.map((item) => (
            <Button
              key={item.id}
              variant="ghost"
              className={headingItemVariants({
                active: item.id === activeContentId,
                depth: item.depth as 1 | 2 | 3 | 4 | 5 | 6,
              })}
              onClick={(e) => {
                btnProps.onClick(e, item, 'instant');

                const node = NodeApi.get(editor, item.path);
                const el = node ? editor.api.toDOMNode(node) : undefined;

                if (!el) return;
                // keeps the heading out from under a sticky toolbar
                const previous = el.style.scrollMarginTop;
                el.style.scrollMarginTop = SCROLL_MARGIN_TOP;
                el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                window.setTimeout(() => {
                  el.style.scrollMarginTop = previous;
                }, 1000);
              }}
              aria-current={
                item.id === activeContentId ? 'location' : undefined
              }
            >
              {item.title}
            </Button>
          ))
        ) : (
          <div className="text-gray-500 text-sm">
            {t('createHeadingToDisplayToc')}
          </div>
        )}
      </div>
      {props.children}
    </PlateElement>
  );
}
