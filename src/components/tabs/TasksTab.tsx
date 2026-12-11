import { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type {
  OpsProject,
  OpsTask,
  OpsTaskSection,
  OpsTaskStep,
  OpsTeamMember,
  TaskCategory,
} from '../../lib/types';
import { formatShortDate, supabase, toInputDate } from '../../lib/supabase';

interface TasksTabProps {
  project: OpsProject;
  tasks: OpsTask[];
  sections: OpsTaskSection[];
  steps: OpsTaskStep[];
  currentUser: OpsTeamMember;
  onRefresh: () => Promise<void>;
}

type FilterKey = 'all' | 'open' | 'permit' | 'done';

export default function TasksTab({
  project,
  tasks,
  sections,
  steps,
  currentUser,
  onRefresh,
}: TasksTabProps) {
  const [filter, setFilter] = useState<FilterKey>('all');
  const [expandedTasks, setExpandedTasks] = useState<Record<string, boolean>>({});
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({});

  const [showAddTask, setShowAddTask] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<TaskCategory>('task');
  const [newNotes, setNewNotes] = useState('');
  const [createDefaultSections, setCreateDefaultSections] = useState(true);

  const [addingSectionTaskId, setAddingSectionTaskId] = useState<string | null>(null);
  const [newSectionTitle, setNewSectionTitle] = useState('');

  const [stepDrafts, setStepDrafts] = useState<Record<string, string>>({});
  const [stampTarget, setStampTarget] = useState<{
    kind: 'task' | 'step';
    id: string;
    by: string;
    date: string;
  } | null>(null);

  const filteredTasks = tasks
    .filter((t) => {
      if (filter === 'open') return !t.is_completed;
      if (filter === 'permit') return t.category === 'permit';
      if (filter === 'done') return t.is_completed;
      return true;
    })
    .sort((a, b) => a.sort_order - b.sort_order);

  const toggleTaskExpand = (id: string) =>
    setExpandedTasks((prev) => ({ ...prev, [id]: !prev[id] }));

  const toggleSectionExpand = (id: string) =>
    setExpandedSections((prev) => ({ ...prev, [id]: prev[id] === false }));

  const handleToggleTaskComplete = async (task: OpsTask) => {
    const nextDone = !task.is_completed;
    await supabase
      .from('tasks')
      .update({
        is_completed: nextDone,
        status: nextDone ? 'done' : 'open',
        completed_by: nextDone ? currentUser.display_name : null,
        completed_at: nextDone ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', task.id);
    await onRefresh();
  };

  const handleToggleStepComplete = async (step: OpsTaskStep) => {
    const nextDone = !step.is_completed;
    await supabase
      .from('task_steps')
      .update({
        is_completed: nextDone,
        completed_by: nextDone ? currentUser.display_name : null,
        completed_at: nextDone ? new Date().toISOString() : null,
      })
      .eq('id', step.id);
    await onRefresh();
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const { data: created } = await supabase
      .from('tasks')
      .insert({
        project_id: project.id,
        title: newTitle.trim(),
        category: newCategory,
        notes: newNotes.trim(),
        sort_order: tasks.length + 1,
      })
      .select()
      .single();

    if (created && createDefaultSections) {
      await supabase.from('task_sections').insert([
        { task_id: created.id, project_id: project.id, title: 'Section 1', sort_order: 1 },
        { task_id: created.id, project_id: project.id, title: 'Section 2', sort_order: 2 },
        { task_id: created.id, project_id: project.id, title: 'Section 3', sort_order: 3 },
      ]);
      setExpandedTasks((prev) => ({ ...prev, [created.id]: true }));
    }
    setNewTitle('');
    setNewNotes('');
    setShowAddTask(false);
    await onRefresh();
  };

  const handleAddSection = async (taskId: string) => {
    if (!newSectionTitle.trim()) return;
    const existing = sections.filter((s) => s.task_id === taskId).length;
    await supabase.from('task_sections').insert({
      task_id: taskId,
      project_id: project.id,
      title: newSectionTitle.trim(),
      sort_order: existing + 1,
    });
    setNewSectionTitle('');
    setAddingSectionTaskId(null);
    await onRefresh();
  };

  const handleAddStep = async (sectionId: string) => {
    const title = (stepDrafts[sectionId] || '').trim();
    if (!title) return;
    const existing = steps.filter((s) => s.section_id === sectionId).length;
    await supabase.from('task_steps').insert({
      section_id: sectionId,
      project_id: project.id,
      title,
      sort_order: existing + 1,
    });
    setStepDrafts((prev) => ({ ...prev, [sectionId]: '' }));
    await onRefresh();
  };

  const handleSaveTaskNotes = async (taskId: string, notes: string) => {
    await supabase
      .from('tasks')
      .update({ notes, updated_at: new Date().toISOString() })
      .eq('id', taskId);
  };

  const handleDeleteTask = async (taskId: string) => {
    if (!window.confirm('Delete this task and its sections?')) return;
    await supabase.from('tasks').delete().eq('id', taskId);
    await onRefresh();
  };

  const handleSaveStamp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stampTarget) return;
    const iso = new Date(`${stampTarget.date}T12:00:00`).toISOString();
    const table = stampTarget.kind === 'task' ? 'tasks' : 'task_steps';
    await supabase
      .from(table)
      .update({
        completed_by: stampTarget.by.trim() || currentUser.display_name,
        completed_at: iso,
      })
      .eq('id', stampTarget.id);
    setStampTarget(null);
    await onRefresh();
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex gap-1.5 overflow-x-auto pb-0.5">
          {(
            [
              ['all', 'All'],
              ['open', 'Open'],
              ['permit', 'Permits'],
              ['done', 'Done'],
            ] as [FilterKey, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`h-9 shrink-0 rounded-full px-3.5 text-xs font-semibold transition ${
                filter === key
                  ? 'bg-slate-900 text-white'
                  : 'bg-white text-slate-600 ring-1 ring-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setShowAddTask(true)}
          className="flex h-9 shrink-0 items-center gap-1 rounded-full px-3.5 text-xs font-semibold text-white shadow-sm"
          style={{ backgroundColor: project.accent_color }}
        >
          <Plus className="h-4 w-4" />
          <span>Add</span>
        </button>
      </div>

      {filteredTasks.length === 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
          No items here yet. Tap <strong>+ Add</strong> to create one.
        </div>
      )}

      {filteredTasks.map((task) => {
        const isOpen = !!expandedTasks[task.id];
        const taskSections = sections
          .filter((s) => s.task_id === task.id)
          .sort((a, b) => a.sort_order - b.sort_order);
        const taskSteps = steps.filter((st) => st.project_id === project.id && taskSections.some((s) => s.id === st.section_id));
        const doneSteps = taskSteps.filter((st) => st.is_completed).length;

        return (
          <div
            key={task.id}
            className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
          >
            <div className="flex items-start gap-3 p-3.5">
              <button
                type="button"
                onClick={() => handleToggleTaskComplete(task)}
                className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 transition ${
                  task.is_completed
                    ? 'border-emerald-600 bg-emerald-600 text-white'
                    : 'border-slate-300 bg-white'
                }`}
                aria-label="Toggle task complete"
              >
                {task.is_completed && <Check className="h-4 w-4 stroke-[3]" />}
              </button>

              <button
                type="button"
                onClick={() => toggleTaskExpand(task.id)}
                className="min-w-0 flex-1 text-left"
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`text-sm font-bold leading-snug ${
                      task.is_completed ? 'text-slate-400 line-through' : 'text-slate-900'
                    }`}
                  >
                    {task.title}
                  </span>
                  {task.category === 'permit' && (
                    <span className="shrink-0 rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-800 ring-1 ring-amber-200">
                      Permit
                    </span>
                  )}
                </div>

                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  {taskSections.length > 0 && (
                    <span>
                      {taskSections.length} sections · {doneSteps}/{taskSteps.length} steps
                    </span>
                  )}
                  {task.is_completed && task.completed_at && (
                    <span
                      onClick={(e) => {
                        e.stopPropagation();
                        setStampTarget({
                          kind: 'task',
                          id: task.id,
                          by: task.completed_by || currentUser.display_name,
                          date: toInputDate(task.completed_at),
                        });
                      }}
                      className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 ring-1 ring-emerald-200"
                    >
                      ✓ {task.completed_by || 'Team'} · {formatShortDate(task.completed_at)}
                    </span>
                  )}
                </div>
              </button>

              <button
                type="button"
                onClick={() => toggleTaskExpand(task.id)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400"
              >
                {isOpen ? <ChevronDown className="h-5 w-5" /> : <ChevronRight className="h-5 w-5" />}
              </button>
            </div>

            {isOpen && (
              <div className="space-y-3 border-t border-slate-100 bg-slate-50/70 p-3.5">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Task Notes
                  </label>
                  <textarea
                    rows={2}
                    defaultValue={task.notes}
                    onBlur={(e) => handleSaveTaskNotes(task.id, e.target.value)}
                    placeholder="Add quick notes..."
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-teal-600"
                  />
                </div>

                <div className="space-y-2">
                  {taskSections.map((sec) => {
                    const secSteps = steps
                      .filter((st) => st.section_id === sec.id)
                      .sort((a, b) => a.sort_order - b.sort_order);
                    const secDone = secSteps.filter((st) => st.is_completed).length;
                    const secOpen = expandedSections[sec.id] !== false;

                    return (
                      <div
                        key={sec.id}
                        className="overflow-hidden rounded-xl border border-slate-200 bg-white"
                      >
                        <button
                          type="button"
                          onClick={() => toggleSectionExpand(sec.id)}
                          className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-xs font-bold text-slate-800">
                              {sec.title}
                            </div>
                            {sec.notes && (
                              <div className="truncate text-[11px] text-slate-500">{sec.notes}</div>
                            )}
                          </div>
                          <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                            {secDone}/{secSteps.length}
                          </span>
                          {secOpen ? (
                            <ChevronDown className="h-4 w-4 text-slate-400" />
                          ) : (
                            <ChevronRight className="h-4 w-4 text-slate-400" />
                          )}
                        </button>

                        {secOpen && (
                          <div className="space-y-2 border-t border-slate-100 px-3 py-2.5">
                            {secSteps.map((st) => (
                              <div key={st.id} className="flex items-start gap-2.5">
                                <button
                                  type="button"
                                  onClick={() => handleToggleStepComplete(st)}
                                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 transition ${
                                    st.is_completed
                                      ? 'border-emerald-600 bg-emerald-600 text-white'
                                      : 'border-slate-300 bg-white'
                                  }`}
                                >
                                  {st.is_completed && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                                </button>
                                <div className="min-w-0 flex-1">
                                  <div
                                    className={`text-xs font-medium ${
                                      st.is_completed
                                        ? 'text-slate-400 line-through'
                                        : 'text-slate-800'
                                    }`}
                                  >
                                    {st.title}
                                  </div>
                                  {st.is_completed && st.completed_at && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setStampTarget({
                                          kind: 'step',
                                          id: st.id,
                                          by: st.completed_by || currentUser.display_name,
                                          date: toInputDate(st.completed_at),
                                        })
                                      }
                                      className="mt-0.5 inline-block rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800"
                                    >
                                      ✓ {st.completed_by || 'Team'} ·{' '}
                                      {formatShortDate(st.completed_at)}
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}

                            <div className="flex gap-1.5 pt-1">
                              <input
                                value={stepDrafts[sec.id] || ''}
                                onChange={(e) =>
                                  setStepDrafts((prev) => ({ ...prev, [sec.id]: e.target.value }))
                                }
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleAddStep(sec.id);
                                  }
                                }}
                                placeholder="+ Add step to this section..."
                                className="h-9 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs outline-none focus:border-teal-600 focus:bg-white"
                              />
                              <button
                                type="button"
                                onClick={() => handleAddStep(sec.id)}
                                className="h-9 rounded-lg bg-slate-800 px-3 text-xs font-semibold text-white"
                              >
                                Add
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {addingSectionTaskId === task.id ? (
                  <div className="flex gap-2">
                    <input
                      value={newSectionTitle}
                      onChange={(e) => setNewSectionTitle(e.target.value)}
                      placeholder={`Section ${taskSections.length + 1}: ...`}
                      className="h-9 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddSection(task.id)}
                      className="h-9 rounded-xl bg-slate-900 px-3 text-xs font-semibold text-white"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddingSectionTaskId(null)}
                      className="h-9 rounded-xl border border-slate-200 bg-white px-2.5 text-xs text-slate-600"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setAddingSectionTaskId(task.id);
                        setNewSectionTitle(`Section ${taskSections.length + 1}: `);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Section</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteTask(task.id)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}

      {showAddTask && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/40 sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl bg-white p-5 sm:rounded-2xl safe-bottom">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">New Task / Permit</h2>
              <button
                type="button"
                onClick={() => setShowAddTask(false)}
                className="rounded-lg p-1.5 text-slate-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleAddTask} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Title</label>
                <input
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. NWRB Drilling Permit Application"
                  className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setNewCategory('task')}
                  className={`h-10 rounded-xl text-xs font-semibold ring-1 ${
                    newCategory === 'task'
                      ? 'bg-slate-900 text-white ring-slate-900'
                      : 'bg-white text-slate-700 ring-slate-200'
                  }`}
                >
                  To-Do Task
                </button>
                <button
                  type="button"
                  onClick={() => setNewCategory('permit')}
                  className={`h-10 rounded-xl text-xs font-semibold ring-1 ${
                    newCategory === 'permit'
                      ? 'bg-amber-600 text-white ring-amber-600'
                      : 'bg-white text-slate-700 ring-slate-200'
                  }`}
                >
                  Permit / Filing
                </button>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Notes</label>
                <textarea
                  rows={2}
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="Optional requirements or reminders..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={createDefaultSections}
                  onChange={(e) => setCreateDefaultSections(e.target.checked)}
                  className="h-4 w-4 rounded"
                />
                <span>Start with expandable Section 1, Section 2, Section 3</span>
              </label>
              <button
                type="submit"
                className="h-11 w-full rounded-xl bg-slate-900 text-sm font-semibold text-white"
              >
                Create
              </button>
            </form>
          </div>
        </div>
      )}

      {stampTarget && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/40 sm:items-center sm:p-4">
          <div className="w-full max-w-sm rounded-t-3xl bg-white p-5 sm:rounded-2xl safe-bottom">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Edit Completion Stamp</h2>
              <button
                type="button"
                onClick={() => setStampTarget(null)}
                className="rounded-lg p-1.5 text-slate-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveStamp} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Completed By
                </label>
                <input
                  required
                  value={stampTarget.by}
                  onChange={(e) => setStampTarget({ ...stampTarget, by: e.target.value })}
                  className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Completion Date
                </label>
                <input
                  type="date"
                  required
                  value={stampTarget.date}
                  onChange={(e) => setStampTarget({ ...stampTarget, date: e.target.value })}
                  className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm"
                />
              </div>
              <button
                type="submit"
                className="h-11 w-full rounded-xl bg-emerald-700 text-sm font-semibold text-white"
              >
                Update Stamp
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
