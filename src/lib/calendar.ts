export interface CalendarEventInput {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm optional
  projectName?: string;
  location?: string;
  details?: string;
  categoryLabel?: string;
}

/** Normalize raw DB date values (YYYY-MM-DD or ISO timestamp) to YYYY-MM-DD. */
export function normalizeDateKey(raw: string | null | undefined): string {
  if (!raw) return '';
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(String(raw).trim());
  return m ? m[1] : '';
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function addDaysYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

function buildCompactEventDetails(ev: CalendarEventInput): string {
  const lines: string[] = [];
  if (ev.projectName) lines.push(`Project: ${ev.projectName}`);
  if (ev.categoryLabel) lines.push(`Type: ${ev.categoryLabel}`);
  if (ev.location) lines.push(`Location: ${ev.location}`);
  if (ev.details) lines.push(ev.details.trim());
  lines.push('Added from 366 Ops Hub');
  return lines.join('\n');
}

/**
 * Build a zero-OAuth Google Calendar TEMPLATE deep link.
 * Opens the native Google Calendar app on iPhone/Android or web to save immediately.
 */
export function buildGoogleCalendarUrl(ev: CalendarEventInput): string {
  const ymd = normalizeDateKey(ev.date);
  if (!ymd) return 'https://calendar.google.com/calendar/r';

  const compactDate = ymd.replace(/-/g, '');
  let datesParam = '';

  const timeMatch = /^(\d{2}):(\d{2})/.exec((ev.time || '').trim());
  if (timeMatch) {
    const startH = Number(timeMatch[1]);
    const startM = Number(timeMatch[2]);
    const startStr = `${compactDate}T${pad2(startH)}${pad2(startM)}00`;
    const totalEndMins = startH * 60 + startM + 60;
    const endDayOffset = Math.floor(totalEndMins / 1440);
    const endYmd = endDayOffset > 0 ? addDaysYmd(ymd, endDayOffset) : ymd;
    const endMins = totalEndMins % 1440;
    const endH = Math.floor(endMins / 60);
    const endM = endMins % 60;
    const endStr = `${endYmd.replace(/-/g, '')}T${pad2(endH)}${pad2(endM)}00`;
    datesParam = `${startStr}/${endStr}`;
  } else {
    const nextDay = addDaysYmd(ymd, 1).replace(/-/g, '');
    datesParam = `${compactDate}/${nextDay}`;
  }

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: ev.projectName ? `[${ev.projectName}] ${ev.title}` : ev.title,
    dates: datesParam,
    details: buildCompactEventDetails(ev),
  });
  if (ev.location) {
    params.set('location', ev.location);
  }
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function escapeIcsText(val: string): string {
  return val
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function toIcsUtcStamp(d = new Date()): string {
  return (
    `${d.getUTCFullYear()}${pad2(d.getUTCMonth() + 1)}${pad2(d.getUTCDate())}` +
    `T${pad2(d.getUTCHours())}${pad2(d.getUTCMinutes())}${pad2(d.getUTCSeconds())}Z`
  );
}

/**
 * Generate an RFC 5545 .ics calendar payload with native phone VALARM alerts
 * (1 day before + 1 hour before) for Apple Calendar & Android/Google Calendar.
 */
export function buildIcsContent(events: CalendarEventInput[], calendarName = '366 Ops Hub'): string {
  const validEvents = events.filter((e) => Boolean(normalizeDateKey(e.date)));
  const stamp = toIcsUtcStamp();
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//366 Industries//366 Ops Hub//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
  ];

  for (const ev of validEvents) {
    const ymd = normalizeDateKey(ev.date);
    const compactDate = ymd.replace(/-/g, '');
    const timeMatch = /^(\d{2}):(\d{2})/.exec((ev.time || '').trim());
    const summary = ev.projectName ? `[${ev.projectName}] ${ev.title}` : ev.title;

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${ev.id}-${compactDate}@ops.366industries.com`);
    lines.push(`DTSTAMP:${stamp}`);

    if (timeMatch) {
      const startH = Number(timeMatch[1]);
      const startM = Number(timeMatch[2]);
      const totalEndMins = startH * 60 + startM + 60;
      const endDayOffset = Math.floor(totalEndMins / 1440);
      const endYmd = endDayOffset > 0 ? addDaysYmd(ymd, endDayOffset) : ymd;
      const endMins = totalEndMins % 1440;
      const endH = Math.floor(endMins / 60);
      const endM = endMins % 60;
      lines.push(`DTSTART:${compactDate}T${pad2(startH)}${pad2(startM)}00`);
      lines.push(`DTEND:${endYmd.replace(/-/g, '')}T${pad2(endH)}${pad2(endM)}00`);
    } else {
      const nextDay = addDaysYmd(ymd, 1).replace(/-/g, '');
      lines.push(`DTSTART;VALUE=DATE:${compactDate}`);
      lines.push(`DTEND;VALUE=DATE:${nextDay}`);
    }

    lines.push(`SUMMARY:${escapeIcsText(summary)}`);
    lines.push(`DESCRIPTION:${escapeIcsText(buildCompactEventDetails(ev))}`);
    if (ev.location) {
      lines.push(`LOCATION:${escapeIcsText(ev.location)}`);
    }

    // 1-day advance alert + 1-hour alert so phones notify outside the app
    lines.push('BEGIN:VALARM');
    lines.push('ACTION:DISPLAY');
    lines.push(`DESCRIPTION:Tomorrow: ${escapeIcsText(ev.title)}`);
    lines.push('TRIGGER:-P1D');
    lines.push('END:VALARM');

    lines.push('BEGIN:VALARM');
    lines.push('ACTION:DISPLAY');
    lines.push(`DESCRIPTION:Soon: ${escapeIcsText(ev.title)}`);
    lines.push('TRIGGER:-PT1H');
    lines.push('END:VALARM');

    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export function downloadIcsFile(
  events: CalendarEventInput[],
  filename = '366-ops-schedule.ics',
  calendarName = '366 Ops Hub'
): void {
  const ics = buildIcsContent(events, calendarName);
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Format YYYY-MM-DD as concise label + tone (`overdue` | `today` | `soon` | `future`).
 */
export function formatCalendarDateBadge(
  rawDate: string | null | undefined,
  rawTime?: string | null,
  isCompleted = false
): { text: string; tone: 'overdue' | 'today' | 'soon' | 'future' | 'done' } | null {
  const ymd = normalizeDateKey(rawDate);
  if (!ymd) return null;

  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const dateLabel = dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const timeMatch = /^(\d{2}):(\d{2})/.exec((rawTime || '').trim());
  let timeSuffix = '';
  if (timeMatch) {
    const h = Number(timeMatch[1]);
    const min = Number(timeMatch[2]);
    const h12 = h % 12 || 12;
    const ampm = h >= 12 ? 'PM' : 'AM';
    timeSuffix = ` ${h12}:${pad2(min)} ${ampm}`;
  }
  const text = `${dateLabel}${timeSuffix}`;

  if (isCompleted) return { text, tone: 'done' };

  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const targetMidnight = dt.getTime();
  const diffDays = Math.round((targetMidnight - todayMidnight) / 86400000);

  if (diffDays < 0) return { text, tone: 'overdue' };
  if (diffDays === 0) return { text: `Today${timeSuffix}`, tone: 'today' };
  if (diffDays <= 3) return { text, tone: 'soon' };
  return { text, tone: 'future' };
}
