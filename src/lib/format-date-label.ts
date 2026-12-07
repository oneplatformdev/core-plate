import { parseCanonicalDateValue } from '@platejs/date';

const pad = (value: number) => String(value).padStart(2, '0');

/**
 * Label of a date element: always the date itself as `31.12.2026`, never
 * «Today» / «Yesterday» / «Tomorrow». `suffix` is the year mark of the
 * interface language (the `dateSuffix` message, e.g. «р.»).
 */
export function formatDateLabel(
  value: { date?: string; rawDate?: string },
  suffix = ''
) {
  if (value.rawDate) return value.rawDate;
  if (!value.date) return undefined;

  const parsed = parseCanonicalDateValue(value.date);
  if (!parsed) return value.date;

  const day = pad(parsed.getDate());
  const month = pad(parsed.getMonth() + 1);

  return `${day}.${month}.${parsed.getFullYear()}${suffix}`;
}
