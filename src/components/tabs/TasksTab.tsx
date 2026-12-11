import { useState } from 'react';
import { Check, ChevronDown, ChevronRight, Plus, Trash2 } from 'lucide-react';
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
        <div className="grid flex-1 grid-cols-4 gap-0.5 rounded-[10px] bg-[#767680]/15 p-0.5 text-[12px] font-semibold">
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
              className={`h-8 rounded-[8px] transition ${
                filter === key ? 'bg-white text-[#1C1C1E] shadow-sm' : 'text-[#3C3C43]/70'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setShowAddTask(true)}
          className="flex h-9 shrink-0 items-center gap-1 rounded-full bg-[#007AFF] px-3.5 text-[13px] font-semibold text-white active:opacity-80"
        >
          <Plus className="h-4 w-4" />
          <span>New</span>
        </button>
      </div>

      {filteredTasks.length === 0 && (
        <div className="rounded-2xl bg-white p-6 text-center text-[14px] text-[#8E8E93] shadow-[0_1px_3px_rgba(0,0,0,0.05)]">
          No items here yet. Tap <strong>+ New</strong> to add one.
        </div>
      )}

      {filteredTasks.map((task) => {
        const isOpen = !!expandedTasks[task.id];
        const taskSections = sections
          .filter((s) => s.task_id === task.id)
          .sort((a, b) => a.sort_order - b.sort_order);
        const taskSteps = steps.filter(
          (st) => st.project_id === project.id && taskSections.some((s) => s.id === st.section_id)
        );
        const doneSteps = taskSteps.filter((st) => st.is_completed).length;

        return (
          <div
            key={task.id}
            className="overflow-hidden rounded-2xl bg-white shadow-[0_1px_3px_rgba(0,0,0,0.06)]"
          >
            <div className="flex items-start gap-3 p-4">
              <button
                type="button"
                onClick={() => handleToggleTaskComplete(task)}
                className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition ${
                  task.is_completed
                    ? 'border-[#34C759] bg-[#34C759] text-white'
                    : 'border-[#C7C7CC] bg-white'
                }`}
                aria-label="Toggle task complete"
              >
                {task.is_completed && <Check className="h-3.5 w-3.5 stroke-[3]" />}
              </button>

              <button
                type="button"
                onClick={() => toggleTaskExpand(task.id)}
                className="min-w-0 flex-1 text-left"
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`text-[15px] font-semibold leading-snug ${
                      task.is_completed ? 'text-[#8E8E93] line-through' : 'text-[#1C1C1E]'
                    }`}
                  >
                    {task.title}
                  </span>
                  {task.category === 'permit' && (
                    <span className="shrink-0 rounded-md bg-[#FF9500]/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#C93400]">
                      Permit
                    </span>
                  )}
                </div>

                <div className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-[#8E8E93]">
                  {taskSections.length > 0 && (
                    <span className="tabular-nums">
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
                      className="inline-flex items-center gap-1 rounded-full bg-[#34C759]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#248A3D]"
                    >
                      ✓ {task.completed_by || 'Team'} · {formatShortDate(task.completed_at)}
                    </span>
                  )}
                </div>
              </button>

              <button
                type="button"
                onClick={() => toggleTaskExpand(task.id)}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#8E8E93]"
              >
                {isOpen ? (
                  <ChevronDown className="h-5 w-5" />
                ) : (
                  <ChevronRight className="h-5 w-5" />
                )}
              </button>
            </div>

            {isOpen && (
              <div className="space-y-3 border-t border-black/[0.06] bg-[#F2F2F7]/65 p-3.5">
                <textarea
                  rows={2}
                  defaultValue={task.notes}
                  onBlur={(e) => handleSaveTaskNotes(task.id, e.target.value)}
                  placeholder="Task notes..."
                  className="w-full rounded-xl bg-white px-3.5 py-2.5 text-[16px] text-[#1C1C1E] outline-none placeholder:text-[#8E8E93]"
                />

                <div className="space-y-2">
                  {taskSections.map((sec) => {
                    const secSteps = steps
                      .filter((st) => st.section_id === sec.id)
                      .sort((a, b) => a.sort_order - b.sort_order);
                    const secDone = secSteps.filter((st) => st.is_completed).length;
                    const secOpen = expandedSections[sec.id] !== false;

                    return (
                      <div key={sec.id} className="overflow-hidden rounded-2xl bg-white">
                        <button
                          type="button"
                          onClick={() => toggleSectionExpand(sec.id)}
                          className="flex w-full items-center justify-between gap-2 px-3.5 py-3 text-left"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[14px] font-semibold text-[#1C1C1E]">
                              {sec.title}
                            </div>
                            {sec.notes && (
                              <div className="truncate text-[12px] text-[#8E8E93]">{sec.notes}</div>
                            )}
                          </div>
                          <span className="shrink-0 rounded-full bg-[#F2F2F7] px-2.5 py-0.5 text-[12px] font-semibold tabular-nums text-[#8E8E93]">
                            {secDone}/{secSteps.length}
                          </span>
                          {secOpen ? (
                            <ChevronDown className="h-4 w-4 text-[#8E8E93]" />
                          ) : (
                            <ChevronRight className="h-4 w-4 text-[#8E8E93]" />
                          )}
                        </button>

                        {secOpen && (
                          <div className="divide-y divide-black/[0.06] border-t border-black/[0.06] px-3.5">
                            {secSteps.map((st) => (
                              <div key={st.id} className="flex items-start gap-3 py-2.5">
                                <button
                                  type="button"
                                  onClick={() => handleToggleStepComplete(st)}
                                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition ${
                                    st.is_completed
                                      ? 'border-[#34C759] bg-[#34C759] text-white'
                                      : 'border-[#C7C7CC] bg-white'
                                  }`}
                                >
                                  {st.is_completed && <Check className="h-3 w-3 stroke-[3]" />}
                                </button>
                                <div className="min-w-0 flex-1">
                                  <div
                                    className={`text-[14px] leading-snug ${
                                      st.is_completed
                                        ? 'text-[#8E8E93] line-through'
                                        : 'text-[#1C1C1E]'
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
                                      className="mt-1 inline-block rounded-full bg-[#34C759]/15 px-2 py-0.5 text-[11px] font-semibold text-[#248A3D]"
                                    >
                                      ✓ {st.completed_by || 'Team'} ·{' '}
                                      {formatShortDate(st.completed_at)}
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}

                            <div className="flex items-center gap-2 py-2.5">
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
                                placeholder="+ Add step..."
                                className="h-10 flex-1 rounded-xl bg-[#F2F2F7] px-3 text-[16px] outline-none placeholder:text-[#8E8E93]"
                              />
                              <button
                                type="button"
                                onClick={() => handleAddStep(sec.id)}
                                className="h-10 rounded-xl bg-[#007AFF] px-3.5 text-[14px] font-semibold text-white"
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
                      className="h-10 flex-1 rounded-xl bg-white px-3 text-[16px] outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddSection(task.id)}
                      className="h-10 rounded-xl bg-[#007AFF] px-3.5 text-[14px] font-semibold text-white"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddingSectionTaskId(null)}
                      className="h-10 rounded-xl bg-white px-3 text-[14px] text-[#8E8E93]"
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
                      className="inline-flex items-center gap-1 text-[14px] font-semibold text-[#007AFF]"
                    >
                      <Plus className="h-4 w-4" />
                      <span>Add Section</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteTask(task.id)}
                      className="inline-flex items-center gap-1 text-[13px] font-medium text-[#FF3B30]"
                    >
                      <Trash2 className="h-4 w-4" />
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
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-[24px] bg-[#F2F2F7] p-5 sm:rounded-[24px] safe-bottom">
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-black/15 sm:hidden" />
            <div className="mb-4 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setShowAddTask(false)}
                className="text-[16px] text-[#007AFF]"
              >
                Cancel
              </button>
              <h2 className="text-[17px] font-semibold text-[#1C1C1E]">New Task</h2>
              <button
                type="button"
                disabled={!newTitle.trim()}
                onClick={handleAddTask}
                className="text-[16px] font-semibold text-[#007AFF] disabled:opacity-40"
              >
                Add
              </button>
            </div>
            <form onSubmit={handleAddTask} className="space-y-3">
              <div className="overflow-hidden rounded-2xl bg-white">
                <input
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Title (e.g. NWRB Drilling Permit)"
                  className="h-12 w-full border-b border-black/[0.06] px-4 text-[16px] outline-none"
                />
                <textarea
                  rows={3}
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="Notes (optional)"
                  className="w-full px-4 py-3 text-[16px] outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-0.5 rounded-[10px] bg-[#767680]/15 p-0.5 text-[14px] font-semibold">
                <button
                  type="button"
                  onClick={() => setNewCategory('task')}
                  className={`h-9 rounded-[8px] ${
                    newCategory === 'task' ? 'bg-white text-[#1C1C1E] shadow-sm' : 'text-[#8E8E93]'
                  }`}
                >
                  To-Do Task
                </button>
                <button
                  type="button"
                  onClick={() => setNewCategory('permit')}
                  className={`h-9 rounded-[8px] ${
                    newCategory === 'permit'
                      ? 'bg-white text-[#C93400] shadow-sm'
                      : 'text-[#8E8E93]'
                  }`}
                >
                  Permit / Filing
                </button>
              </div>

              <label className="flex items-center justify-between rounded-2xl bg-white px-4 py-3 text-[14px] font-medium text-[#1C1C1E]">
                <span>Include Section 1, 2 &amp; 3</span>
                <input
                  type="checkbox"
                  checked={createDefaultSections}
                  onChange={(e) => setCreateDefaultSections(e.target.checked)}
                  className="h-5 w-5 accent-[#007AFF]"
                />
              </label>
            </form>
          </div>
        </div>
      )}

      {stampTarget && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 sm:items-center sm:p-4">
          <div className="w-full max-w-sm rounded-t-[24px] bg-[#F2F2F7] p-5 sm:rounded-[24px] safe-bottom">
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-black/15 sm:hidden" />
            <div className="mb-4 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setStampTarget(null)}
                className="text-[16px] text-[#007AFF]"
              >
                Cancel
              </button>
              <h2 className="text-[17px] font-semibold text-[#1C1C1E]">Completed Stamp</h2>
              <button
                type="button"
                onClick={handleSaveStamp}
                className="text-[16px] font-semibold text-[#007AFF]"
              >
                Save
              </button>
            </div>
            <form onSubmit={handleSaveStamp} className="overflow-hidden rounded-2xl bg-white">
              <input
                required
                value={stampTarget.by}
                onChange={(e) => setStampTarget({ ...stampTarget, by: e.target.value })}
                placeholder="Completed by"
                className="h-12 w-full border-b border-black/[0.06] px-4 text-[16px] outline-none"
              />
              <input
                type="date"
                required
                value={stampTarget.date}
                onChange={(e) => setStampTarget({ ...stampTarget, date: e.target.value })}
                className="h-12 w-full px-4 text-[16px] outline-none"
              />
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
