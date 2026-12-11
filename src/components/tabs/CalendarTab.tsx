import { useMemo, useState } from 'react';
import {
  Bell,
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  Info,
  MapPin,
  Plus,
} from 'lucide-react';
import type {
  OpsFile,
  OpsLocation,
  OpsProject,
  OpsTask,
  OpsTaskSection,
  OpsTaskStep,
  OpsTeamMember,
  TaskCategory,
} from '../../lib/types';
import { callOpsApi } from '../../lib/opsApi';
import {
  buildGoogleCalendarUrl,
  downloadIcsFile,
  formatCalendarDateBadge,
  normalizeDateKey,
  type CalendarEventInput,
} from '../../lib/calendar';
import ItemDetailSheet, { type LineTarget } from '../ItemDetailSheet';

interface CalendarTabProps {
  project: OpsProject;
  locations: OpsLocation[];
  tasks: OpsTask[];
  sections: OpsTaskSection[];
  steps: OpsTaskStep[];
  files: OpsFile[];
  currentUser: OpsTeamMember;
  onRefresh: () => Promise<void>;
}

type ScheduledEntry =
  | {
      uid: string;
      kind: 'project';
      date: string;
      time: string;
      title: string;
      subtitle: string;
      locationText: string;
      isCompleted: boolean;
      calEvent: CalendarEventInput;
    }
  | {
      uid: string;
      kind: 'task';
      date: string;
      time: string;
      title: string;
      subtitle: string;
      locationText: string;
      isCompleted: boolean;
      task: OpsTask;
      calEvent: CalendarEventInput;
    }
  | {
      uid: string;
      kind: 'step';
      date: string;
      time: string;
      title: string;
      subtitle: string;
      locationText: string;
      isCompleted: boolean;
      step: OpsTaskStep;
      parentTask: OpsTask;
      calEvent: CalendarEventInput;
    };

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toMonthKey(year: number, month0: number): { year: number; month0: number } {
  const dt = new Date(year, month0, 1);
  return { year: dt.getFullYear(), month0: dt.getMonth() };
}

export default function CalendarTab({
  project,
  locations,
  tasks,
  sections,
  steps,
  files,
  currentUser,
  onRefresh,
}: CalendarTabProps) {
  const now = new Date();
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth0, setViewMonth0] = useState(now.getMonth());
  const [selectedDay, setSelectedDay] = useState<string>('');
  const [filterMode, setFilterMode] = useState<'upcoming' | 'all' | 'month'>('upcoming');
  const [detailTarget, setDetailTarget] = useState<LineTarget | null>(null);

  // Target Date quick editor
  const [targetDateDraft, setTargetDateDraft] = useState(normalizeDateKey(project.target_date));
  const [savingTargetDate, setSavingTargetDate] = useState(false);

  // Schedule modal state
  const [schedModalOpen, setSchedModalOpen] = useState(false);
  const [schedMode, setSchedMode] = useState<'existing' | 'new'>('existing');
  const [existingPickKey, setExistingPickKey] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<TaskCategory>('permit');
  const [newLocId, setNewLocId] = useState('');
  const [schedDate, setSchedDate] = useState(
    `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`
  );
  const [schedTime, setSchedTime] = useState('');
  const [savingSched, setSavingSched] = useState(false);

  const locMap = useMemo(() => {
    const map = new Map<string, OpsLocation>();
    locations.forEach((l) => map.set(l.id, l));
    return map;
  }, [locations]);

  const taskMap = useMemo(() => {
    const map = new Map<string, OpsTask>();
    tasks.forEach((t) => map.set(t.id, t));
    return map;
  }, [tasks]);

  const sectionMap = useMemo(() => {
    const map = new Map<string, OpsTaskSection>();
    sections.forEach((s) => map.set(s.id, s));
    return map;
  }, [sections]);

  const allEntries = useMemo<ScheduledEntry[]>(() => {
    const list: ScheduledEntry[] = [];
    const projDate = normalizeDateKey(project.target_date);
    if (projDate) {
      list.push({
        uid: `project-${project.id}`,
        kind: 'project',
        date: projDate,
        time: '',
        title: `${project.name} — Target Date`,
        subtitle: project.subtitle || project.country_region || 'Project Milestone',
        locationText: project.country_region,
        isCompleted: false,
        calEvent: {
          id: `project-${project.id}`,
          title: `${project.name} Target Date`,
          date: projDate,
          projectName: project.name,
          location: project.country_region,
          categoryLabel: 'Project Milestone',
          details: project.subtitle || project.notes,
        },
      });
    }

    for (const t of tasks) {
      const ymd = normalizeDateKey(t.due_date);
      if (!ymd) continue;
      const loc = t.location_id ? locMap.get(t.location_id) : undefined;
      const locText = loc
        ? `${loc.name}${loc.city ? ` (${loc.city})` : ''}`
        : project.country_region;
      list.push({
        uid: `task-${t.id}`,
        kind: 'task',
        date: ymd,
        time: t.due_time || '',
        title: t.title,
        subtitle: t.category === 'permit' ? 'Permit / Filing' : 'To-Do Line',
        locationText: loc ? loc.name : '',
        isCompleted: t.is_completed,
        task: t,
        calEvent: {
          id: t.id,
          title: t.title,
          date: ymd,
          time: t.due_time || '',
          projectName: project.name,
          location: locText,
          categoryLabel: t.category === 'permit' ? 'Permit / Filing' : 'To-Do Task',
          details: [
            t.contact_name ? `Contact: ${t.contact_name}${t.contact_phone ? ` (${t.contact_phone})` : ''}` : '',
            t.notes,
          ]
            .filter(Boolean)
            .join('\n'),
        },
      });
    }

    for (const st of steps) {
      const ymd = normalizeDateKey(st.due_date);
      if (!ymd) continue;
      const sec = sectionMap.get(st.section_id);
      const parentTask = sec ? taskMap.get(sec.task_id) : undefined;
      if (!parentTask) continue;
      const loc = (st.location_id && locMap.get(st.location_id)) ||
        (parentTask.location_id && locMap.get(parentTask.location_id)) ||
        undefined;
      const locText = loc
        ? `${loc.name}${loc.city ? ` (${loc.city})` : ''}`
        : project.country_region;
      list.push({
        uid: `step-${st.id}`,
        kind: 'step',
        date: ymd,
        time: st.due_time || '',
        title: st.title,
        subtitle: `${parentTask.title}${sec ? ` · ${sec.title}` : ''}`,
        locationText: loc ? loc.name : '',
        isCompleted: st.is_completed,
        step: st,
        parentTask,
        calEvent: {
          id: st.id,
          title: st.title,
          date: ymd,
          time: st.due_time || '',
          projectName: project.name,
          location: locText,
          categoryLabel: `Step of ${parentTask.title}`,
          details: [
            st.contact_name ? `Contact: ${st.contact_name}${st.contact_phone ? ` (${st.contact_phone})` : ''}` : '',
            st.notes,
          ]
            .filter(Boolean)
            .join('\n'),
        },
      });
    }

    list.sort((a, b) => {
      const keyA = `${a.date} ${a.time || '23:59'}`;
      const keyB = `${b.date} ${b.time || '23:59'}`;
      return keyA.localeCompare(keyB);
    });
    return list;
  }, [project, tasks, steps, locMap, sectionMap, taskMap]);

  const eventsByDay = useMemo(() => {
    const map = new Map<string, ScheduledEntry[]>();
    for (const ev of allEntries) {
      const arr = map.get(ev.date) || [];
      arr.push(ev);
      map.set(ev.date, arr);
    }
    return map;
  }, [allEntries]);

  const todayYmd = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
  const viewMonthPrefix = `${viewYear}-${pad2(viewMonth0 + 1)}`;

  const visibleEntries = useMemo(() => {
    if (selectedDay) {
      return eventsByDay.get(selectedDay) || [];
    }
    if (filterMode === 'month') {
      return allEntries.filter((e) => e.date.startsWith(viewMonthPrefix));
    }
    if (filterMode === 'upcoming') {
      return allEntries.filter((e) => !e.isCompleted || e.date >= todayYmd);
    }
    return allEntries;
  }, [allEntries, eventsByDay, selectedDay, filterMode, viewMonthPrefix, todayYmd]);

  // Month grid math
  const firstWeekday = new Date(viewYear, viewMonth0, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth0 + 1, 0).getDate();
  const gridCells: (number | null)[] = [
    ...Array<null>(firstWeekday).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (gridCells.length % 7 !== 0) gridCells.push(null);

  const monthTitle = new Date(viewYear, viewMonth0, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const handleSaveTargetDate = async () => {
    setSavingTargetDate(true);
    try {
      await callOpsApi('update_project', {
        id: project.id,
        target_date: targetDateDraft || null,
      });
      await onRefresh();
    } finally {
      setSavingTargetDate(false);
    }
  };

  const openScheduleModal = (prefillDate?: string) => {
    const d = prefillDate || selectedDay || todayYmd;
    setSchedDate(d);
    setSchedTime('');
    const unscheduledTasks = tasks.filter((t) => !normalizeDateKey(t.due_date) && !t.is_completed);
    const unscheduledSteps = steps.filter((s) => !normalizeDateKey(s.due_date) && !s.is_completed);
    if (unscheduledTasks.length > 0) {
      setSchedMode('existing');
      setExistingPickKey(`task:${unscheduledTasks[0].id}`);
    } else if (unscheduledSteps.length > 0) {
      setSchedMode('existing');
      setExistingPickKey(`step:${unscheduledSteps[0].id}`);
    } else {
      setSchedMode('new');
      setExistingPickKey('');
    }
    setNewTitle('');
    setNewLocId(locations[0]?.id || '');
    setSchedModalOpen(true);
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schedDate || savingSched) return;
    setSavingSched(true);
    try {
      if (schedMode === 'existing' && existingPickKey) {
        const [kind, id] = existingPickKey.split(':');
        if (kind === 'task') {
          await callOpsApi('update_task', {
            id,
            due_date: schedDate,
            due_time: schedTime.trim(),
          });
        } else if (kind === 'step') {
          await callOpsApi('update_step', {
            id,
            due_date: schedDate,
            due_time: schedTime.trim(),
          });
        }
      } else if (schedMode === 'new' && newTitle.trim()) {
        await callOpsApi('create_task', {
          project_id: project.id,
          location_id: newLocId || null,
          title: newTitle.trim(),
          category: newCategory,
          fee_currency: project.default_currency,
          due_date: schedDate,
          due_time: schedTime.trim(),
          sort_order: tasks.length + 1,
          create_default_sections: false,
        });
      }
      setSchedModalOpen(false);
      await onRefresh();
    } finally {
      setSavingSched(false);
    }
  };

  const handleToggleEntryDone = async (entry: ScheduledEntry) => {
    if (entry.kind === 'task') {
      const next = !entry.task.is_completed;
      await callOpsApi('update_task', {
        id: entry.task.id,
        is_completed: next,
        status: next ? 'done' : 'open',
        completed_by: next ? currentUser.display_name : null,
        completed_at: next ? new Date().toISOString() : null,
      });
      await onRefresh();
    } else if (entry.kind === 'step') {
      const next = !entry.step.is_completed;
      await callOpsApi('update_step', {
        id: entry.step.id,
        is_completed: next,
        completed_by: next ? currentUser.display_name : null,
        completed_at: next ? new Date().toISOString() : null,
      });
      await onRefresh();
    }
  };

  const uncompletedCalEvents = allEntries
    .filter((e) => !e.isCompleted)
    .map((e) => e.calEvent);

  const savedTargetDate = normalizeDateKey(project.target_date);
  const targetBadge = formatCalendarDateBadge(savedTargetDate);

  return (
    <div className="space-y-3 pb-4">
      {/* Top Action Strip + Project Target Date */}
      <div className="rounded-2xl bg-white p-3.5 shadow-[0_1px_3px_rgba(0,0,0,0.06)]">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wide text-[#8E8E93]">
              Project Target / Launch Date
            </div>
            <div className="mt-0.5 flex items-center gap-2">
              {targetBadge ? (
                <span className="text-[15px] font-bold text-[#1C1C1E]">{targetBadge.text}</span>
              ) : (
                <span className="text-[13px] text-[#8E8E93]">No target date set</span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {uncompletedCalEvents.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  downloadIcsFile(
                    uncompletedCalEvents,
                    `${project.slug || 'project'}-calendar.ics`,
                    project.name
                  )
                }
                className="flex h-8 items-center gap-1 rounded-full bg-[#34C759]/15 px-2.5 text-[12px] font-semibold text-[#248A3D] active:opacity-80"
              >
                <Bell className="h-3.5 w-3.5" />
                <span>Sync Phone ({uncompletedCalEvents.length})</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => openScheduleModal()}
              className="flex h-8 items-center gap-1 rounded-full bg-[#007AFF] px-3 text-[12px] font-semibold text-white active:opacity-80"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Schedule</span>
            </button>
          </div>
        </div>

        <div className="mt-2.5 flex items-center gap-2 border-t border-black/[0.06] pt-2.5">
          <input
            type="date"
            value={targetDateDraft}
            onChange={(e) => setTargetDateDraft(e.target.value)}
            className="h-9 flex-1 rounded-xl bg-[#F2F2F7] px-3 text-[16px] outline-none"
          />
          {targetDateDraft !== savedTargetDate && (
            <button
              type="button"
              disabled={savingTargetDate}
              onClick={handleSaveTargetDate}
              className="h-9 rounded-xl bg-[#007AFF] px-3 text-[13px] font-semibold text-white"
            >
              {savingTargetDate ? '...' : 'Save'}
            </button>
          )}
          {savedTargetDate && (
            <a
              href={buildGoogleCalendarUrl({
                id: `target-${project.id}`,
                title: `${project.name} Target Date`,
                date: savedTargetDate,
                projectName: project.name,
                location: project.country_region,
                categoryLabel: 'Project Milestone',
              })}
              target="_blank"
              rel="noreferrer"
              className="flex h-9 items-center gap-1 rounded-xl bg-[#F2F2F7] px-2.5 text-[12px] font-semibold text-[#007AFF]"
            >
              <CalendarIcon className="h-3.5 w-3.5" />
              <span>Google Cal</span>
            </a>
          )}
        </div>
      </div>

      {/* Month Grid Card */}
      <div className="rounded-2xl bg-white p-3.5 shadow-[0_1px_3px_rgba(0,0,0,0.06)]">
        <div className="mb-2.5 flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              const prev = toMonthKey(viewYear, viewMonth0 - 1);
              setViewYear(prev.year);
              setViewMonth0(prev.month0);
            }}
            aria-label="Previous Month"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F2F2F7] text-[#1C1C1E]"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <div className="flex items-center gap-2">
            <h2 className="text-[16px] font-bold text-[#1C1C1E]">{monthTitle}</h2>
            <button
              type="button"
              onClick={() => {
                setViewYear(now.getFullYear());
                setViewMonth0(now.getMonth());
                setSelectedDay('');
              }}
              className="rounded-full bg-[#F2F2F7] px-2 py-0.5 text-[11px] font-semibold text-[#007AFF]"
            >
              Today
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              const nxt = toMonthKey(viewYear, viewMonth0 + 1);
              setViewYear(nxt.year);
              setViewMonth0(nxt.month0);
            }}
            aria-label="Next Month"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F2F2F7] text-[#1C1C1E]"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-[#8E8E93]">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
            <div key={d} className="py-1">
              {d}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-y-1 text-center">
          {gridCells.map((day, idx) => {
            if (!day) return <div key={`empty-${idx}`} className="h-11" />;
            const ymd = `${viewYear}-${pad2(viewMonth0 + 1)}-${pad2(day)}`;
            const dayEvents = eventsByDay.get(ymd) || [];
            const isToday = ymd === todayYmd;
            const isSelected = ymd === selectedDay;

            return (
              <button
                key={ymd}
                type="button"
                onClick={() => setSelectedDay(isSelected ? '' : ymd)}
                className={`mx-auto flex h-11 w-10 flex-col items-center justify-center rounded-xl transition ${
                  isSelected
                    ? 'bg-[#007AFF] text-white'
                    : isToday
                      ? 'bg-[#007AFF]/12 font-bold text-[#007AFF]'
                      : 'text-[#1C1C1E] active:bg-[#F2F2F7]'
                }`}
              >
                <span className="text-[14px] leading-none">{day}</span>
                <div className="mt-1 flex h-1.5 items-center gap-0.5">
                  {dayEvents.slice(0, 3).map((ev) => {
                    const dotColor = isSelected
                      ? 'bg-white'
                      : ev.isCompleted
                        ? 'bg-[#34C759]'
                        : ev.kind === 'project'
                          ? 'bg-[#5856D6]'
                          : ev.kind === 'task' && ev.task.category === 'permit'
                            ? 'bg-[#FF9500]'
                            : 'bg-[#007AFF]';
                    return <span key={ev.uid} className={`h-1.5 w-1.5 rounded-full ${dotColor}`} />;
                  })}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Filter Segmented Bar */}
      <div className="flex items-center justify-between gap-2">
        {selectedDay ? (
          <div className="flex w-full items-center justify-between rounded-xl bg-white px-3.5 py-2 shadow-sm">
            <span className="text-[13px] font-semibold text-[#1C1C1E]">
              {formatCalendarDateBadge(selectedDay)?.text} ({visibleEntries.length})
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => openScheduleModal(selectedDay)}
                className="text-[13px] font-semibold text-[#007AFF]"
              >
                + Add on Day
              </button>
              <button
                type="button"
                onClick={() => setSelectedDay('')}
                className="text-[13px] text-[#8E8E93]"
              >
                Show All
              </button>
            </div>
          </div>
        ) : (
          <div className="grid w-full grid-cols-3 gap-0.5 rounded-[10px] bg-[#767680]/15 p-0.5 text-[12px] font-semibold">
            {(['upcoming', 'month', 'all'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setFilterMode(m)}
                className={`h-8 rounded-[8px] capitalize ${
                  filterMode === m ? 'bg-white text-[#1C1C1E] shadow-sm' : 'text-[#8E8E93]'
                }`}
              >
                {m === 'month' ? 'This Month' : m}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Events List */}
      <div className="divide-y divide-black/[0.06] overflow-hidden rounded-2xl bg-white shadow-[0_1px_3px_rgba(0,0,0,0.06)]">
        {visibleEntries.length === 0 && (
          <div className="px-4 py-6 text-center">
            <div className="text-[14px] font-medium text-[#8E8E93]">
              No scheduled dates in this view.
            </div>
            <button
              type="button"
              onClick={() => openScheduleModal()}
              className="mt-2 inline-flex h-9 items-center gap-1 rounded-full bg-[#007AFF]/12 px-4 text-[13px] font-semibold text-[#007AFF]"
            >
              <Plus className="h-4 w-4" />
              <span>Schedule a Task or Permit</span>
            </button>
          </div>
        )}

        {visibleEntries.map((ev) => {
          const badge = formatCalendarDateBadge(ev.date, ev.time, ev.isCompleted);
          const badgeTone =
            badge?.tone === 'overdue'
              ? 'bg-[#FF3B30]/12 text-[#D70015]'
              : badge?.tone === 'today'
                ? 'bg-[#FF9500]/18 text-[#C93400]'
                : badge?.tone === 'soon'
                  ? 'bg-[#007AFF]/12 text-[#007AFF]'
                  : badge?.tone === 'done'
                    ? 'bg-[#34C759]/12 text-[#248A3D]'
                    : 'bg-[#F2F2F7] text-[#636366]';

          return (
            <div key={ev.uid} className="flex items-start gap-2.5 px-3.5 py-3">
              {ev.kind === 'project' ? (
                <div className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#5856D6]/15 text-[#5856D6]">
                  <CalendarIcon className="h-3 w-3" />
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => handleToggleEntryDone(ev)}
                  aria-label="Toggle completed"
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                    ev.isCompleted
                      ? 'border-[#34C759] bg-[#34C759] text-white'
                      : 'border-[#C7C7CC] bg-white'
                  }`}
                >
                  {ev.isCompleted && <Check className="h-3 w-3 stroke-[3]" />}
                </button>
              )}

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  {badge && (
                    <span className={`rounded px-1.5 py-0.5 text-[10.5px] font-bold ${badgeTone}`}>
                      {badge.text}
                    </span>
                  )}
                  {ev.locationText && (
                    <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#8E8E93]">
                      <MapPin className="h-2.5 w-2.5" />
                      <span className="truncate max-w-[140px]">{ev.locationText}</span>
                    </span>
                  )}
                </div>

                <div
                  className={`mt-1 text-[14.5px] font-semibold leading-snug ${
                    ev.isCompleted ? 'text-[#8E8E93] line-through' : 'text-[#1C1C1E]'
                  }`}
                >
                  {ev.title}
                </div>
                <div className="text-[11.5px] text-[#8E8E93]">{ev.subtitle}</div>

                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <a
                    href={buildGoogleCalendarUrl(ev.calEvent)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-7 items-center gap-1 rounded-lg bg-[#007AFF]/12 px-2.5 text-[11.5px] font-semibold text-[#007AFF] active:opacity-75"
                  >
                    <CalendarIcon className="h-3 w-3" />
                    <span>+ Google Cal</span>
                  </a>
                  <button
                    type="button"
                    onClick={() =>
                      downloadIcsFile(
                        [ev.calEvent],
                        `${ev.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ics`,
                        project.name
                      )
                    }
                    className="inline-flex h-7 items-center gap-1 rounded-lg bg-[#34C759]/12 px-2.5 text-[11.5px] font-semibold text-[#248A3D] active:opacity-75"
                  >
                    <Bell className="h-3 w-3" />
                    <span>Phone Alert</span>
                  </button>
                  {ev.kind !== 'project' && (
                    <button
                      type="button"
                      onClick={() =>
                        setDetailTarget(
                          ev.kind === 'task'
                            ? { kind: 'task', item: ev.task }
                            : { kind: 'step', item: ev.step, parentTask: ev.parentTask }
                        )
                      }
                      className="inline-flex h-7 items-center gap-1 rounded-lg bg-[#F2F2F7] px-2.5 text-[11.5px] font-semibold text-[#636366]"
                    >
                      <Info className="h-3 w-3" />
                      <span>Details</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add / Assign Date Modal */}
      {schedModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-[24px] bg-[#F2F2F7] p-5 sm:rounded-[24px] safe-bottom">
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-black/15 sm:hidden" />
            <div className="mb-3.5 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setSchedModalOpen(false)}
                className="text-[16px] text-[#007AFF]"
              >
                Cancel
              </button>
              <h2 className="text-[16px] font-semibold text-[#1C1C1E]">Schedule on Calendar</h2>
              <button
                type="button"
                disabled={savingSched || (schedMode === 'existing' ? !existingPickKey : !newTitle.trim())}
                onClick={handleSaveSchedule}
                className="text-[16px] font-semibold text-[#007AFF] disabled:opacity-40"
              >
                {savingSched ? 'Saving' : 'Save'}
              </button>
            </div>

            <form onSubmit={handleSaveSchedule} className="space-y-3">
              <div className="grid grid-cols-2 gap-0.5 rounded-[10px] bg-[#767680]/15 p-0.5 text-[13px] font-semibold">
                <button
                  type="button"
                  onClick={() => setSchedMode('existing')}
                  className={`h-8 rounded-[8px] ${
                    schedMode === 'existing' ? 'bg-white text-[#1C1C1E] shadow-sm' : 'text-[#8E8E93]'
                  }`}
                >
                  Link Roadmap Line
                </button>
                <button
                  type="button"
                  onClick={() => setSchedMode('new')}
                  className={`h-8 rounded-[8px] ${
                    schedMode === 'new' ? 'bg-white text-[#1C1C1E] shadow-sm' : 'text-[#8E8E93]'
                  }`}
                >
                  New Permit / Task
                </button>
              </div>

              <div className="overflow-hidden rounded-2xl bg-white">
                {schedMode === 'existing' ? (
                  <select
                    value={existingPickKey}
                    onChange={(e) => setExistingPickKey(e.target.value)}
                    className="h-12 w-full border-b border-black/[0.06] bg-white px-4 text-[16px] outline-none"
                  >
                    <option value="">Select task or step...</option>
                    {tasks.map((t) => (
                      <option key={t.id} value={`task:${t.id}`}>
                        {t.category === 'permit' ? '[Permit]' : '[Task]'} {t.title}
                        {normalizeDateKey(t.due_date) ? ` (${normalizeDateKey(t.due_date)})` : ''}
                      </option>
                    ))}
                    {steps.map((st) => (
                      <option key={st.id} value={`step:${st.id}`}>
                        [Step] {st.title}
                        {normalizeDateKey(st.due_date) ? ` (${normalizeDateKey(st.due_date)})` : ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  <>
                    <input
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      placeholder="Permit / Task title..."
                      className="h-12 w-full border-b border-black/[0.06] px-4 text-[16px] outline-none"
                    />
                    <div className="grid grid-cols-2 divide-x divide-black/[0.06] border-b border-black/[0.06]">
                      <select
                        value={newCategory}
                        onChange={(e) => setNewCategory(e.target.value as TaskCategory)}
                        className="h-11 bg-white px-3 text-[15px] outline-none"
                      >
                        <option value="permit">Permit / Filing</option>
                        <option value="task">To-Do Task</option>
                      </select>
                      <select
                        value={newLocId}
                        onChange={(e) => setNewLocId(e.target.value)}
                        className="h-11 bg-white px-3 text-[15px] outline-none"
                      >
                        <option value="">General</option>
                        {locations.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}

                <div className="grid grid-cols-2 divide-x divide-black/[0.06]">
                  <label className="px-3 py-2">
                    <span className="block text-[10px] font-semibold uppercase text-[#8E8E93]">
                      Date
                    </span>
                    <input
                      type="date"
                      required
                      value={schedDate}
                      onChange={(e) => setSchedDate(e.target.value)}
                      className="mt-0.5 w-full bg-transparent text-[16px] outline-none"
                    />
                  </label>
                  <label className="px-3 py-2">
                    <span className="block text-[10px] font-semibold uppercase text-[#8E8E93]">
                      Time (optional)
                    </span>
                    <input
                      type="time"
                      value={schedTime}
                      onChange={(e) => setSchedTime(e.target.value)}
                      className="mt-0.5 w-full bg-transparent text-[16px] outline-none"
                    />
                  </label>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {detailTarget && (
        <ItemDetailSheet
          project={project}
          target={detailTarget}
          locations={locations}
          files={files}
          currentUser={currentUser}
          onClose={() => setDetailTarget(null)}
          onRefresh={onRefresh}
        />
      )}
    </div>
  );
}
