import { useEffect, useMemo, useState } from 'react';
import { Bell, Calendar, ChevronDown, ChevronLeft, ChevronRight, Clock, X } from 'lucide-react';
import {
  buildGoogleCalendarUrl,
  downloadIcsFile,
  normalizeDateKey,
  type CalendarEventInput,
} from '../lib/calendar';

export interface CalendarDotItem {
  id: string;
  date: string; // YYYY-MM-DD
  color: string;
  title: string;
  isCompleted?: boolean;
}

interface MonthYearCalendarGridProps {
  selectedDate: string; // YYYY-MM-DD or ''
  onSelectDate: (ymd: string) => void;
  events?: CalendarDotItem[];
  compact?: boolean;
  initialYear?: number;
  initialMonth0?: number;
}

const MONTH_NAMES_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const WEEKDAY_SHORT = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function getTodayYmd(): string {
  const n = new Date();
  return `${n.getFullYear()}-${pad2(n.getMonth() + 1)}-${pad2(n.getDate())}`;
}

function parseYmdParts(ymd: string): { year: number; month0: number; day: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec((ymd || '').trim());
  if (!m) return null;
  return { year: Number(m[1]), month0: Number(m[2]) - 1, day: Number(m[3]) };
}

function shiftMonth(year: number, month0: number, delta: number): { year: number; month0: number } {
  const d = new Date(year, month0 + delta, 1);
  return { year: d.getFullYear(), month0: d.getMonth() };
}

export function formatReadableDate(ymd: string): string {
  const p = parseYmdParts(ymd);
  if (!p) return 'Pick a date';
  return new Date(p.year, p.month0, p.day).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function MonthYearCalendarGrid({
  selectedDate,
  onSelectDate,
  events = [],
  compact = false,
  initialYear,
  initialMonth0,
}: MonthYearCalendarGridProps) {
  const todayYmd = getTodayYmd();
  const parsedSel = parseYmdParts(selectedDate);
  const now = new Date();

  const [viewYear, setViewYear] = useState(initialYear ?? parsedSel?.year ?? now.getFullYear());
  const [viewMonth0, setViewMonth0] = useState(initialMonth0 ?? parsedSel?.month0 ?? now.getMonth());
  const [pickerOpen, setPickerOpen] = useState(false);

  // When parent clears or jumps selectedDate programmatically to a new month, follow it cleanly
  useEffect(() => {
    const p = parseYmdParts(selectedDate);
    if (p && compact) {
      setViewYear(p.year);
      setViewMonth0(p.month0);
    }
  }, [selectedDate, compact]);

  const eventsByDay = useMemo(() => {
    const map = new Map<string, CalendarDotItem[]>();
    for (const ev of events) {
      const ymd = normalizeDateKey(ev.date);
      if (!ymd) continue;
      const arr = map.get(ymd) || [];
      arr.push(ev);
      map.set(ymd, arr);
    }
    return map;
  }, [events]);

  const monthLabel = new Date(viewYear, viewMonth0, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  // Compute full 35-42 cell matrix including leading/trailing days so navigation matches mobile phones
  const firstWeekday = new Date(viewYear, viewMonth0, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth0 + 1, 0).getDate();
  const prevMonthInfo = shiftMonth(viewYear, viewMonth0, -1);
  const prevMonthDays = new Date(prevMonthInfo.year, prevMonthInfo.month0 + 1, 0).getDate();
  const nextMonthInfo = shiftMonth(viewYear, viewMonth0, 1);

  interface GridCell {
    ymd: string;
    dayNum: number;
    inCurrentMonth: boolean;
    targetYear: number;
    targetMonth0: number;
  }

  const cells: GridCell[] = [];
  for (let i = firstWeekday - 1; i >= 0; i--) {
    const d = prevMonthDays - i;
    cells.push({
      ymd: `${prevMonthInfo.year}-${pad2(prevMonthInfo.month0 + 1)}-${pad2(d)}`,
      dayNum: d,
      inCurrentMonth: false,
      targetYear: prevMonthInfo.year,
      targetMonth0: prevMonthInfo.month0,
    });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({
      ymd: `${viewYear}-${pad2(viewMonth0 + 1)}-${pad2(d)}`,
      dayNum: d,
      inCurrentMonth: true,
      targetYear: viewYear,
      targetMonth0: viewMonth0,
    });
  }
  let nextDay = 1;
  while (cells.length % 7 !== 0) {
    const d = nextDay++;
    cells.push({
      ymd: `${nextMonthInfo.year}-${pad2(nextMonthInfo.month0 + 1)}-${pad2(d)}`,
      dayNum: d,
      inCurrentMonth: false,
      targetYear: nextMonthInfo.year,
      targetMonth0: nextMonthInfo.month0,
    });
  }

  const quickYears = [viewYear - 1, viewYear, viewYear + 1, viewYear + 2];

  return (
    <div className="rounded-2xl bg-white p-3.5 shadow-[0_1px_3px_rgba(0,0,0,0.06)]">
      {/* Month / Year Header */}
      <div className="mb-2.5 flex items-center justify-between gap-1">
        <button
          type="button"
          onClick={() => {
            const prev = shiftMonth(viewYear, viewMonth0, -1);
            setViewYear(prev.year);
            setViewMonth0(prev.month0);
          }}
          aria-label="Previous Month"
          className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F2F2F7] text-[#1C1C1E] active:opacity-70"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => setPickerOpen((v) => !v)}
          className="flex items-center gap-1 rounded-full bg-[#F2F2F7] px-3.5 py-1.5 text-[15px] font-bold text-[#1C1C1E] active:opacity-75"
        >
          <span>{monthLabel}</span>
          <ChevronDown
            className={`h-4 w-4 text-[#007AFF] transition-transform ${
              pickerOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              const n = new Date();
              setViewYear(n.getFullYear());
              setViewMonth0(n.getMonth());
              setPickerOpen(false);
              onSelectDate(todayYmd);
            }}
            className="rounded-full bg-[#007AFF]/12 px-2.5 py-1 text-[11.5px] font-semibold text-[#007AFF] active:opacity-75"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => {
              const nxt = shiftMonth(viewYear, viewMonth0, 1);
              setViewYear(nxt.year);
              setViewMonth0(nxt.month0);
            }}
            aria-label="Next Month"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F2F2F7] text-[#1C1C1E] active:opacity-70"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Inline Month & Year Picker Overlay */}
      {pickerOpen ? (
        <div className="space-y-3 py-1">
          <div className="flex items-center justify-between gap-1">
            <button
              type="button"
              onClick={() => setViewYear((y) => y - 1)}
              aria-label="Previous Year"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F2F2F7] text-[#1C1C1E]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-1.5">
              {quickYears.map((yr) => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => setViewYear(yr)}
                  className={`rounded-full px-3 py-1 text-[13px] font-bold transition ${
                    yr === viewYear
                      ? 'bg-[#007AFF] text-white'
                      : 'bg-[#F2F2F7] text-[#1C1C1E]'
                  }`}
                >
                  {yr}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setViewYear((y) => y + 1)}
              aria-label="Next Year"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F2F2F7] text-[#1C1C1E]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {MONTH_NAMES_SHORT.map((mName, idx) => {
              const active = idx === viewMonth0;
              return (
                <button
                  key={mName}
                  type="button"
                  onClick={() => {
                    setViewMonth0(idx);
                    setPickerOpen(false);
                  }}
                  className={`h-11 rounded-xl text-[14px] font-semibold transition ${
                    active
                      ? 'bg-[#007AFF] text-white shadow-sm'
                      : 'bg-[#F2F2F7] text-[#1C1C1E] active:bg-[#E5E5EA]'
                  }`}
                >
                  {mName}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <>
          {/* Weekday Headers */}
          <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-[#8E8E93]">
            {WEEKDAY_SHORT.map((w, i) => (
              <div key={`${w}-${i}`} className="py-1">
                {w}
              </div>
            ))}
          </div>

          {/* Full 28-31 Day Grid */}
          <div className="grid grid-cols-7 gap-y-1 text-center">
            {cells.map((cell) => {
              const dayEvents = eventsByDay.get(cell.ymd) || [];
              const isToday = cell.ymd === todayYmd;
              const isSelected = cell.ymd === selectedDate;

              return (
                <button
                  key={cell.ymd}
                  type="button"
                  onClick={() => {
                    if (!cell.inCurrentMonth) {
                      setViewYear(cell.targetYear);
                      setViewMonth0(cell.targetMonth0);
                    }
                    onSelectDate(cell.ymd);
                  }}
                  className={`flex flex-col items-center justify-start rounded-xl pt-1.5 transition ${
                    compact ? 'h-[42px]' : 'h-[52px]'
                  } ${
                    isSelected
                      ? 'bg-[#007AFF] text-white shadow-sm'
                      : isToday
                        ? 'bg-[#FF3B30]/12 text-[#FF3B30] font-bold'
                        : cell.inCurrentMonth
                          ? 'text-[#1C1C1E] active:bg-[#F2F2F7]'
                          : 'text-[#C7C7CC] active:bg-[#F2F2F7]'
                  }`}
                >
                  <span
                    className={`text-[14px] leading-none ${
                      isSelected || isToday ? 'font-bold' : 'font-medium'
                    }`}
                  >
                    {cell.dayNum}
                  </span>

                  {/* Event markers */}
                  {compact ? (
                    <div className="mt-1 flex h-1.5 items-center gap-0.5">
                      {dayEvents.slice(0, 3).map((ev) => (
                        <span
                          key={ev.id}
                          className="h-1.5 w-1.5 rounded-full"
                          style={{
                            backgroundColor: isSelected ? '#FFFFFF' : ev.color,
                          }}
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="mt-1 flex w-full flex-col items-center gap-0.5 px-1">
                      {dayEvents.slice(0, 2).map((ev) => (
                        <div
                          key={ev.id}
                          className="h-1 w-full max-w-[34px] rounded-full"
                          style={{
                            backgroundColor: isSelected
                              ? 'rgba(255,255,255,0.92)'
                              : ev.isCompleted
                                ? '#34C759'
                                : ev.color,
                          }}
                        />
                      ))}
                      {dayEvents.length > 2 && (
                        <span
                          className={`text-[8.5px] font-bold leading-none ${
                            isSelected ? 'text-white/90' : 'text-[#8E8E93]'
                          }`}
                        >
                          +{dayEvents.length - 2}
                        </span>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

interface DatePickerPopupProps {
  open: boolean;
  title: string;
  subtitle?: string;
  initialDate: string;
  initialTime?: string;
  showTime?: boolean;
  events?: CalendarDotItem[];
  calEventBuilder?: (date: string, time: string) => CalendarEventInput;
  saving?: boolean;
  onSave: (date: string, time: string) => Promise<void> | void;
  onClose: () => void;
}

const TIME_PRESETS = [
  { label: 'All Day', value: '' },
  { label: '9:00 AM', value: '09:00' },
  { label: '1:00 PM', value: '13:00' },
  { label: '3:00 PM', value: '15:00' },
];

export function DatePickerPopup({
  open,
  title,
  subtitle,
  initialDate,
  initialTime = '',
  showTime = true,
  events = [],
  calEventBuilder,
  saving = false,
  onSave,
  onClose,
}: DatePickerPopupProps) {
  const [pickedDate, setPickedDate] = useState(() => normalizeDateKey(initialDate) || getTodayYmd());
  const [pickedTime, setPickedTime] = useState(initialTime || '');

  useEffect(() => {
    if (open) {
      setPickedDate(normalizeDateKey(initialDate) || getTodayYmd());
      setPickedTime(initialTime || '');
    }
  }, [open, initialDate, initialTime]);

  if (!open) return null;

  const calEvent = pickedDate && calEventBuilder ? calEventBuilder(pickedDate, pickedTime) : null;

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/45 sm:items-center sm:p-4">
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-[24px] bg-[#F2F2F7] p-4 sm:rounded-[24px] safe-bottom">
        <div className="mx-auto mb-2.5 h-1.5 w-10 rounded-full bg-black/15 sm:hidden" />

        <div className="mb-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="text-[16px] text-[#007AFF]"
          >
            Cancel
          </button>
          <div className="min-w-0 flex-1 text-center">
            <h3 className="truncate text-[16px] font-semibold text-[#1C1C1E]">{title}</h3>
            {subtitle && <p className="truncate text-[11px] text-[#8E8E93]">{subtitle}</p>}
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={() => onSave(pickedDate, pickedTime)}
            className="text-[16px] font-semibold text-[#007AFF] disabled:opacity-40"
          >
            {saving ? 'Saving' : 'Save'}
          </button>
        </div>

        {/* Selected Date Banner + Clear */}
        <div className="mb-2.5 flex items-center justify-between rounded-2xl bg-white px-3.5 py-2.5 shadow-sm">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-[#007AFF]" />
            <span className="text-[14px] font-semibold text-[#1C1C1E]">
              {pickedDate ? formatReadableDate(pickedDate) : 'No date selected'}
            </span>
          </div>
          {pickedDate && (
            <button
              type="button"
              onClick={() => {
                setPickedDate('');
                setPickedTime('');
              }}
              className="flex items-center gap-0.5 text-[12px] font-semibold text-[#FF3B30]"
            >
              <X className="h-3.5 w-3.5" />
              <span>Clear</span>
            </button>
          )}
        </div>

        {/* Interactive 30-31 Day Calendar Grid with Month & Year Select */}
        <MonthYearCalendarGrid
          selectedDate={pickedDate}
          onSelectDate={(ymd) => setPickedDate(ymd)}
          events={events}
          compact={true}
        />

        {/* Time Quick Chips & Custom Time */}
        {showTime && pickedDate && (
          <div className="mt-2.5 rounded-2xl bg-white p-3 shadow-sm">
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#8E8E93]">
                <Clock className="h-3.5 w-3.5" />
                <span>TIME REMINDER</span>
              </div>
              <input
                type="time"
                value={pickedTime}
                onChange={(e) => setPickedTime(e.target.value)}
                className="rounded-lg bg-[#F2F2F7] px-2.5 py-1 text-[16px] outline-none"
              />
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {TIME_PRESETS.map((preset) => {
                const active = pickedTime === preset.value;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setPickedTime(preset.value)}
                    className={`h-8 rounded-lg text-[12px] font-semibold transition ${
                      active
                        ? 'bg-[#007AFF] text-white'
                        : 'bg-[#F2F2F7] text-[#1C1C1E]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Instant 1-Tap Google Calendar & Phone Alert inside popup */}
        {calEvent && (
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <a
              href={buildGoogleCalendarUrl(calEvent)}
              target="_blank"
              rel="noreferrer"
              className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-white text-[13px] font-semibold text-[#007AFF] shadow-sm active:opacity-80"
            >
              <Calendar className="h-4 w-4" />
              <span>+ Google Cal</span>
            </a>
            <button
              type="button"
              onClick={() =>
                downloadIcsFile(
                  [calEvent],
                  `${(calEvent.title || 'ops-event').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ics`,
                  calEvent.projectName || '366 Ops Hub'
                )
              }
              className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-white text-[13px] font-semibold text-[#248A3D] shadow-sm active:opacity-80"
            >
              <Bell className="h-4 w-4" />
              <span>Phone Alert (.ics)</span>
            </button>
          </div>
        )}

        <button
          type="button"
          disabled={saving}
          onClick={() => onSave(pickedDate, pickedTime)}
          className="mt-3 h-11 w-full rounded-2xl bg-[#007AFF] text-[15px] font-semibold text-white shadow-sm active:opacity-85 disabled:opacity-40"
        >
          {saving ? 'Saving to Calendar...' : pickedDate ? 'Save Date to Calendar' : 'Clear Scheduled Date'}
        </button>
      </div>
    </div>
  );
}
