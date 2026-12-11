import { useMemo, useState } from 'react';
import {
  Bell,
  Calendar as CalendarIcon,
  Check,
  Info,
  MapPin,
  Plus,
  Target,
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
import {
  DatePickerPopup,
  formatReadableDate,
  MonthYearCalendarGrid,
  type CalendarDotItem,
} from '../MobileCalendar';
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
      color: string;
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
      color: string;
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
      color: string;
      step: OpsTaskStep;
      parentTask: OpsTask;
      calEvent: CalendarEventInput;
    };

function pad2(n: number): string {
  return String(n).padStart(2, '0');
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
  const todayYmd = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;

  const [selectedDay, setSelectedDay] = useState<string>(todayYmd);
  const [filterMode, setFilterMode] = useState<'day' | 'upcoming' | 'all'>('day');
  const [detailTarget, setDetailTarget] = useState<LineTarget | null>(null);

  // Target Date popup picker
  const [targetPickerOpen, setTargetPickerOpen] = useState(false);
  const [savingTargetDate, setSavingTargetDate] = useState(false);

  // Schedule on Day modal
  const [schedModalOpen, setSchedModalOpen] = useState(false);
  const [schedMode, setSchedMode] = useState<'new' | 'existing'>('new');
  const [existingPickKey, setExistingPickKey] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<TaskCategory>('permit');
  const [newLocId, setNewLocId] = useState('');
  const [schedDate, setSchedDate] = useState(todayYmd);
  const [schedTime, setSchedTime] = useState('');
  const [savingSched, setSavingSched] = useState(false);
  const [schedDatePickerOpen, setSchedDatePickerOpen] = useState(false);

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
        color: '#5856D6',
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
        color: t.is_completed ? '#34C759' : t.category === 'permit' ? '#FF9500' : '#007AFF',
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
        color: st.is_completed ? '#34C759' : '#007AFF',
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

  const calendarDots = useMemo<CalendarDotItem[]>(
    () =>
      allEntries.map((ev) => ({
        id: ev.uid,
        date: ev.date,
        color: ev.color,
        title: ev.title,
        isCompleted: ev.isCompleted,
      })),
    [allEntries]
  );

  const visibleEntries = useMemo(() => {
    if (filterMode === 'day') {
      return allEntries.filter((e) => e.date === selectedDay);
    }
    if (filterMode === 'upcoming') {
      return allEntries.filter((e) => !e.isCompleted || e.date >= todayYmd);
    }
    return allEntries;
  }, [allEntries, filterMode, selectedDay, todayYmd]);

  const openScheduleModal = (prefillDate?: string) => {
    const d = prefillDate || selectedDay || todayYmd;
    setSchedDate(d);
    setSchedTime('');
    const unscheduledTasks = tasks.filter((t) => !normalizeDateKey(t.due_date) && !t.is_completed);
    const unscheduledSteps = steps.filter((s) => !normalizeDateKey(s.due_date) && !s.is_completed);
    setSchedMode('new');
    if (unscheduledTasks.length > 0) {
      setExistingPickKey(`task:${unscheduledTasks[0].id}`);
    } else if (unscheduledSteps.length > 0) {
      setExistingPickKey(`step:${unscheduledSteps[0].id}`);
    } else {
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
      setSelectedDay(schedDate);
      setFilterMode('day');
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
  const selectedDayBadge = formatCalendarDateBadge(selectedDay)?.text || selectedDay;

  return (
    <div className="space-y-3 pb-4">
      {/* Compact Top Strip: Target Milestone & Bulk Phone Sync */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setTargetPickerOpen(true)}
          className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white px-3 text-[12px] font-semibold text-[#1C1C1E] shadow-sm active:opacity-80"
        >
          <Target className="h-3.5 w-3.5 text-[#5856D6]" />
          <span>{targetBadge ? `Target: ${targetBadge.text}` : 'Set Target Date'}</span>
        </button>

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
            className="inline-flex h-8 items-center gap-1 rounded-full bg-[#34C759]/15 px-3 text-[12px] font-semibold text-[#248A3D] active:opacity-80"
          >
            <Bell className="h-3.5 w-3.5" />
            <span>Sync Phone ({uncompletedCalEvents.length})</span>
          </button>
        )}
      </div>

      {/* Main iOS/Android 30-31 Day Interactive Calendar */}
      <MonthYearCalendarGrid
        selectedDate={selectedDay}
        onSelectDate={(ymd) => {
          setSelectedDay(ymd);
          setFilterMode('day');
        }}
        events={calendarDots}
      />

      {/* Selected Day Header + Filter Pills + Add to Day */}
      <div className="flex items-center justify-between gap-2">
        <div className="grid flex-1 grid-cols-3 gap-0.5 rounded-[10px] bg-[#767680]/15 p-0.5 text-[11.5px] font-semibold">
          <button
            type="button"
            onClick={() => setFilterMode('day')}
            className={`h-8 truncate rounded-[8px] px-1 ${
              filterMode === 'day' ? 'bg-white text-[#1C1C1E] shadow-sm' : 'text-[#8E8E93]'
            }`}
          >
            {selectedDayBadge}
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('upcoming')}
            className={`h-8 rounded-[8px] ${
              filterMode === 'upcoming' ? 'bg-white text-[#1C1C1E] shadow-sm' : 'text-[#8E8E93]'
            }`}
          >
            Upcoming
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('all')}
            className={`h-8 rounded-[8px] ${
              filterMode === 'all' ? 'bg-white text-[#1C1C1E] shadow-sm' : 'text-[#8E8E93]'
            }`}
          >
            All ({allEntries.length})
          </button>
        </div>

        <button
          type="button"
          onClick={() => openScheduleModal(selectedDay)}
          className="flex h-9 shrink-0 items-center gap-1 rounded-full bg-[#007AFF] px-3 text-[12.5px] font-semibold text-white shadow-sm active:opacity-80"
        >
          <Plus className="h-4 w-4" />
          <span>Add</span>
        </button>
      </div>

      {/* Agenda Events Underneath */}
      <div className="divide-y divide-black/[0.06] overflow-hidden rounded-2xl bg-white shadow-[0_1px_3px_rgba(0,0,0,0.06)]">
        {visibleEntries.length === 0 && (
          <div className="px-4 py-5 text-center">
            <div className="text-[14px] font-medium text-[#8E8E93]">
              {filterMode === 'day'
                ? `Nothing scheduled for ${formatReadableDate(selectedDay)}.`
                : 'No scheduled dates yet.'}
            </div>
            <button
              type="button"
              onClick={() => openScheduleModal(selectedDay)}
              className="mt-2 inline-flex h-9 items-center gap-1 rounded-full bg-[#007AFF]/12 px-4 text-[13px] font-semibold text-[#007AFF]"
            >
              <Plus className="h-4 w-4" />
              <span>Add to {selectedDayBadge}</span>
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
                  <Target className="h-3 w-3" />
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
                      <span className="max-w-[140px] truncate">{ev.locationText}</span>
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

      {/* Add / Assign to Calendar Day Modal */}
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
              <h2 className="text-[16px] font-semibold text-[#1C1C1E]">Add to Calendar</h2>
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
                  onClick={() => setSchedMode('new')}
                  className={`h-8 rounded-[8px] ${
                    schedMode === 'new' ? 'bg-white text-[#1C1C1E] shadow-sm' : 'text-[#8E8E93]'
                  }`}
                >
                  New Permit / Task
                </button>
                <button
                  type="button"
                  onClick={() => setSchedMode('existing')}
                  className={`h-8 rounded-[8px] ${
                    schedMode === 'existing' ? 'bg-white text-[#1C1C1E] shadow-sm' : 'text-[#8E8E93]'
                  }`}
                >
                  Pick Existing Line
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
                      autoFocus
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

                <button
                  type="button"
                  onClick={() => setSchedDatePickerOpen(true)}
                  className="flex w-full items-center justify-between px-4 py-3 text-left active:bg-[#F2F2F7]"
                >
                  <span className="text-[14px] text-[#8E8E93]">Selected Day &amp; Time</span>
                  <span className="flex items-center gap-1.5 text-[14px] font-semibold text-[#007AFF]">
                    <CalendarIcon className="h-4 w-4" />
                    <span>
                      {formatReadableDate(schedDate)}
                      {schedTime ? ` · ${schedTime}` : ''}
                    </span>
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Target Date Pop-up Calendar Picker */}
      <DatePickerPopup
        open={targetPickerOpen}
        title="Project Target Date"
        subtitle={project.name}
        initialDate={savedTargetDate}
        showTime={false}
        events={calendarDots}
        saving={savingTargetDate}
        calEventBuilder={(date) => ({
          id: `target-${project.id}`,
          title: `${project.name} Target Date`,
          date,
          projectName: project.name,
          location: project.country_region,
          categoryLabel: 'Project Milestone',
        })}
        onClose={() => setTargetPickerOpen(false)}
        onSave={async (date) => {
          setSavingTargetDate(true);
          try {
            await callOpsApi('update_project', {
              id: project.id,
              target_date: date || null,
            });
            setTargetPickerOpen(false);
            await onRefresh();
          } finally {
            setSavingTargetDate(false);
          }
        }}
      />

      {/* Schedule Modal Date Pop-up Picker */}
      <DatePickerPopup
        open={schedDatePickerOpen}
        title="Choose Day & Time"
        subtitle={project.name}
        initialDate={schedDate}
        initialTime={schedTime}
        events={calendarDots}
        onClose={() => setSchedDatePickerOpen(false)}
        onSave={(date, time) => {
          if (date) setSchedDate(date);
          setSchedTime(time);
          setSchedDatePickerOpen(false);
        }}
      />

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
