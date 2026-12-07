'use client';

import * as React from 'react';

import type { TDateElement } from 'platejs';
import type { SlateElementProps } from 'platejs/static';

import { SlateElement } from 'platejs/static';
import { usePlateI18n } from '@/i18n/provider';
import { formatDateLabel } from '@/lib/format-date-label';

export function DateElementStatic(props: SlateElementProps<TDateElement>) {
  const { element } = props;
  const { t } = usePlateI18n();

  return (
    <SlateElement as="span" className="inline-block" {...props}>
      <span className="w-fit rounded-sm bg-muted px-1 text-muted-foreground">
        {element.date || element.rawDate ? (
          formatDateLabel(element, t('dateSuffix'))
        ) : (
          <span>{t('pickDate')}</span>
        )}
      </span>
      {props.children}
    </SlateElement>
  );
}
