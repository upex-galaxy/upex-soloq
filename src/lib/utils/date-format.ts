const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

const SHORT_DATE: Intl.DateTimeFormatOptions = {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
};

export function formatCalendarDate(
  value: string | null | undefined,
  locale = 'en-US',
  options: Intl.DateTimeFormatOptions = SHORT_DATE
): string {
  if (!value) return '-';

  const match = DATE_ONLY.exec(value);
  if (match) {
    const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
    return date.toLocaleDateString(locale, { ...options, timeZone: 'UTC' });
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(locale, options);
}
