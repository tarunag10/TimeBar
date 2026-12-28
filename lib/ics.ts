import { parseISO, addDays, format } from 'date-fns';
import { CalculationResult } from '@/types/rules';
import { getRule, hasRule } from '@/lib/rules';
import { generateId } from '@/lib/utils';

type IcsInput = {
  result: CalculationResult;
  claimType: string;
};

/** Escape a value for an iCalendar TEXT property (RFC 5545 §3.3.11). */
function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

/** Fold a content line to at most 75 octets, continuing with CRLF + space (RFC 5545 §3.1). */
function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;
  const chunks: string[] = [];
  let current = '';
  let currentBytes = 0;
  for (const ch of line) {
    const bytes = encoder.encode(ch).length;
    if (currentBytes + bytes > 75) {
      chunks.push(current);
      current = ' ';
      currentBytes = 1;
    }
    current += ch;
    currentBytes += bytes;
  }
  chunks.push(current);
  return chunks.join('\r\n');
}

/** Current UTC timestamp in iCalendar DATE-TIME form (DTSTAMP must be UTC). */
function utcStamp(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

export function generateIcsContent({ result, claimType }: IcsInput): string | null {
  if (result.status === 'manual_review') return null;
  const expiryStr = result.adjustedExpiryDate || result.primaryExpiryDate;
  if (!expiryStr) return null;

  const rule = hasRule(claimType) ? getRule(claimType) : undefined;
  if (!rule) return null;

  const expiryDate = parseISO(expiryStr);
  const dtStart = format(expiryDate, 'yyyyMMdd');
  const dtEnd = format(addDays(expiryDate, 1), 'yyyyMMdd');
  const now = utcStamp(new Date());
  const uid = `timebar-${claimType}-${dtStart}-${generateId()}@timebar.app`;

  const summary = `TimeBar: ${rule.title} limitation deadline`;
  const description = [
    `Statute: ${result.statuteRefs.map(ref => `${ref.act}, ${ref.section}`).join('; ')}`,
    '',
    'This is an informational legal-timing estimate, not legal advice.',
    'Jurisdiction: England & Wales only. Scotland and Northern Ireland have different rules.',
    'Human practitioner review is recommended before issue.',
    'Verify all dates independently with a qualified professional.',
  ]
    .map(escapeIcsText)
    .join('\\n');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//TimeBar//Limitation Calculator//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${escapeIcsText(uid)}`,
    `DTSTAMP:${now}`,
    `DTSTART;VALUE=DATE:${dtStart}`,
    `DTEND;VALUE=DATE:${dtEnd}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `DESCRIPTION:${description}`,
    'BEGIN:VALARM',
    'TRIGGER:-P90D',
    'ACTION:DISPLAY',
    'DESCRIPTION:90 days until limitation deadline',
    'END:VALARM',
    'BEGIN:VALARM',
    'TRIGGER:-P30D',
    'ACTION:DISPLAY',
    'DESCRIPTION:30 days until limitation deadline',
    'END:VALARM',
    'BEGIN:VALARM',
    'TRIGGER:-P7D',
    'ACTION:DISPLAY',
    'DESCRIPTION:7 days until limitation deadline',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return lines.map(foldIcsLine).join('\r\n') + '\r\n';
}

export function downloadIcsFile(icsContent: string, claimType: string): void {
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `timebar-${claimType}-deadline.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
