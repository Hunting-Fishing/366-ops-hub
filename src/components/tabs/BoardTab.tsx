import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Eraser,
  Info,
  MapPin,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import type {
  OpsFile,
  OpsLocation,
  OpsProject,
  OpsTask,
  OpsTaskSection,
  OpsTaskStep,
  OpsTeamMember,
  OpsWhiteboard,
  WhiteboardStroke,
} from '../../lib/types';
import { formatMoney, formatShortDate } from '../../lib/supabase';
import { callOpsApi } from '../../lib/opsApi';
import ItemDetailSheet, { type LineTarget } from '../ItemDetailSheet';

interface BoardTabProps {
  project: OpsProject;
  locations: OpsLocation[];
  tasks: OpsTask[];
  sections: OpsTaskSection[];
  steps: OpsTaskStep[];
  files: OpsFile[];
  whiteboard: OpsWhiteboard | null;
  currentUser: OpsTeamMember;
  onRefresh: () => Promise<void>;
}

type BoardView = 'flow' | 'columns' | 'sketch' | 'notes';
type ItemFilter = 'all' | 'open' | 'permit' | 'done' | 'priced';

const PEN_COLORS = ['#1C1C1E', '#007AFF', '#FF3B30', '#34C759'];

export default function BoardTab({
  project,
  locations,
  tasks,
  sections,
  steps,
  files,
  whiteboard,
  currentUser,
  onRefresh,
}: BoardTabProps) {
  const [view, setView] = useState<BoardView>('flow');
  const [statusFilter, setStatusFilter] = useState<ItemFilter>('all');
  const [locFilter, setLocFilter] = useState<string>('all');
  const [showCardsOnSketch, setShowCardsOnSketch] = useState(true);
  const [detailTarget, setDetailTarget] = useState<LineTarget | null>(null);

  const [notes, setNotes] = useState(project.notes || '');
  const [notesMsg, setNotesMsg] = useState('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [strokes, setStrokes] = useState<WhiteboardStroke[]>(whiteboard?.strokes || []);
  const [drawing, setDrawing] = useState(false);
  const [activeColor, setActiveColor] = useState('#1C1C1E');
  const [eraser, setEraser] = useState(false);
  const [boardMsg, setBoardMsg] = useState('');

  useEffect(() => {
    setNotes(project.notes || '');
  }, [project.id, project.notes]);

  useEffect(() => {
    setStrokes(whiteboard?.strokes || []);
  }, [project.id, whiteboard]);

  useEffect(() => {
    if (view !== 'sketch') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#E5E5EA';
    for (let gx = 20; gx < w; gx += 24) {
      for (let gy = 20; gy < h; gy += 24) {
        ctx.fillRect(gx, gy, 1.5, 1.5);
      }
    }

    for (const s of strokes) {
      if (s.points.length < 2) continue;
      ctx.beginPath();
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.moveTo(s.points[0].x * w, s.points[0].y * h);
      for (let i = 1; i < s.points.length; i++) {
        ctx.lineTo(s.points[i].x * w, s.points[i].y * h);
      }
      ctx.stroke();
    }
  }, [view, strokes]);

  const orderedLocations = [...locations].sort((a, b) => a.sort_order - b.sort_order);
  const locById = new Map(orderedLocations.map((l) => [l.id, l]));

  const matchesFilter = (t: OpsTask): boolean => {
    if (locFilter === 'general' && t.location_id) return false;
    if (locFilter !== 'all' && locFilter !== 'general' && t.location_id !== locFilter) return false;
    if (statusFilter === 'open') return !t.is_completed;
    if (statusFilter === 'done') return t.is_completed;
    if (statusFilter === 'permit') return t.category === 'permit';
    if (statusFilter === 'priced') return t.fee_estimate != null && Number(t.fee_estimate) > 0;
    return true;
  };

  const filteredTasks = tasks.filter(matchesFilter).sort((a, b) => a.sort_order - b.sort_order);

  const toggleTask = async (task: OpsTask) => {
    const next = !task.is_completed;
    await callOpsApi('update_task', {
      id: task.id,
      is_completed: next,
      status: next ? 'done' : 'open',
      completed_by: next ? currentUser.display_name : null,
      completed_at: next ? new Date().toISOString() : null,
    });
    await onRefresh();
  };

  const getNormPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getNormPoint(e);
    setDrawing(true);
    setBoardMsg('');
    setStrokes((prev) => [
      ...prev,
      {
        color: eraser ? '#FFFFFF' : activeColor,
        width: eraser ? 18 : 3,
        points: [pt],
      },
    ]);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing) return;
    const pt = getNormPoint(e);
    setStrokes((prev) => {
      if (prev.length === 0) return prev;
      const copy = [...prev];
      const last = copy[copy.length - 1];
      copy[copy.length - 1] = { ...last, points: [...last.points, pt] };
      return copy;
    });
  };

  const handleSaveNotes = async () => {
    await callOpsApi('update_project', { id: project.id, notes });
    setNotesMsg('Saved');
    await onRefresh();
  };

  const handleSaveBoard = async () => {
    await callOpsApi('upsert_whiteboard', {
      project_id: project.id,
      strokes,
      updated_by: currentUser.display_name,
    });
    setBoardMsg('Saved');
    await onRefresh();
  };

  const renderFilterBar = () => (
    <div className="space-y-2 rounded-2xl bg-white p-3 shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-[#8E8E93]">
          Filter Board
        </span>
        <select
          value={locFilter}
          onChange={(e) => setLocFilter(e.target.value)}
          className="h-8 max-w-[65%] rounded-lg bg-[#F2F2F7] px-2.5 text-[13px] font-medium text-[#007AFF] outline-none"
        >
          <option value="all">All Stops ({orderedLocations.length})</option>
          {orderedLocations.map((l, idx) => (
            <option key={l.id} value={l.id}>
              {idx + 1}. {l.name}
            </option>
          ))}
          <option value="general">General</option>
        </select>
      </div>
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
        {(
          [
            ['all', 'All'],
            ['open', 'Open'],
            ['permit', 'Permits'],
            ['priced', 'Priced'],
            ['done', 'Done ✓'],
          ] as [ItemFilter, string][]
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setStatusFilter(k)}
            className={`h-7 shrink-0 rounded-full px-3 text-[12px] font-semibold ${
              statusFilter === k ? 'bg-[#1C1C1E] text-white' : 'bg-[#F2F2F7] text-[#3C3C43]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-4 gap-0.5 rounded-[10px] bg-[#767680]/15 p-0.5 text-[12px] font-semibold">
        {(
          [
            ['flow', 'Flow'],
            ['columns', 'Columns'],
            ['sketch', 'Sketch'],
            ['notes', 'Notes'],
          ] as [BoardView, string][]
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setView(k)}
            className={`h-8 rounded-[8px] transition ${
              view === k ? 'bg-white text-[#1C1C1E] shadow-sm' : 'text-[#3C3C43]/70'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {view !== 'notes' && renderFilterBar()}

      {/* View 1: Auto-Populated Visual Stop Flow */}
      {view === 'flow' && (
        <div className="space-y-3">
          {orderedLocations
            .filter((l) => locFilter === 'all' || locFilter === l.id)
            .map((loc, idx) => {
              const locTasks = filteredTasks.filter((t) => t.location_id === loc.id);
              const locStepsCount = steps.filter((st) => {
                const secIds = sections
                  .filter((s) => locTasks.some((t) => t.id === s.task_id))
                  .map((s) => s.id);
                return secIds.includes(st.section_id);
              }).length;

              return (
                <div key={loc.id} className="relative">
                  <div className="rounded-2xl bg-white p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
                    <div className="flex items-center justify-between gap-2 border-b border-black/[0.06] pb-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#007AFF] text-[12px] font-bold text-white">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-[14.5px] font-bold text-[#1C1C1E]">
                            {loc.name}
                          </div>
                          <div className="truncate text-[11px] text-[#8E8E93]">
                            {loc.city ? `${loc.city} · ` : ''}
                            {(loc.open_days || []).join(' ')} · {loc.open_hours}
                          </div>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-full bg-[#F2F2F7] px-2 py-0.5 text-[11px] font-semibold text-[#8E8E93]">
                        {locTasks.length} lines · {locStepsCount} steps
                      </span>
                    </div>

                    <div className="mt-2 space-y-1.5">
                      {locTasks.length === 0 ? (
                        <div className="py-1 text-[12.5px] text-[#8E8E93]">
                          No items match this filter.
                        </div>
                      ) : (
                        locTasks.map((t) => (
                          <div
                            key={t.id}
                            className="flex items-center justify-between gap-2 rounded-xl bg-[#F2F2F7]/75 px-3 py-2"
                          >
                            <button
                              type="button"
                              onClick={() => toggleTask(t)}
                              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                                t.is_completed
                                  ? 'border-[#34C759] bg-[#34C759] text-white'
                                  : 'border-[#C7C7CC] bg-white'
                              }`}
                            >
                              {t.is_completed && <Check className="h-3 w-3 stroke-[3]" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => setDetailTarget({ kind: 'task', item: t })}
                              className="min-w-0 flex-1 text-left"
                            >
                              <div
                                className={`truncate text-[13.5px] font-medium ${
                                  t.is_completed ? 'text-[#8E8E93] line-through' : 'text-[#1C1C1E]'
                                }`}
                              >
                                {t.title}
                              </div>
                            </button>
                            {t.fee_estimate != null && (
                              <span className="text-[12px] font-bold tabular-nums text-[#1C1C1E]">
                                {formatMoney(t.fee_estimate, t.fee_currency || project.default_currency)}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => setDetailTarget({ kind: 'task', item: t })}
                              className="text-[#007AFF]"
                            >
                              <Info className="h-4 w-4" />
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
        </div>
      )}

      {/* View 2: Auto-Populated Horizontal Columns Board */}
      {view === 'columns' && (
        <div className="flex gap-3 overflow-x-auto pb-2 no-scrollbar">
          {(
            [
              {
                title: 'Open Tasks',
                color: '#007AFF',
                items: filteredTasks.filter((t) => !t.is_completed && t.category !== 'permit'),
              },
              {
                title: 'Permits',
                color: '#FF9500',
                items: filteredTasks.filter((t) => !t.is_completed && t.category === 'permit'),
              },
              {
                title: 'Done ✓',
                color: '#34C759',
                items: filteredTasks.filter((t) => t.is_completed),
              },
            ] as const
          ).map((col) => (
            <div
              key={col.title}
              className="w-[78vw] max-w-[300px] shrink-0 rounded-2xl bg-white p-3 shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
            >
              <div className="mb-2.5 flex items-center justify-between border-b border-black/[0.06] pb-2">
                <div className="flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: col.color }}
                  />
                  <span className="text-[13.5px] font-bold text-[#1C1C1E]">{col.title}</span>
                </div>
                <span className="rounded-full bg-[#F2F2F7] px-2 py-0.5 text-[11px] font-semibold text-[#8E8E93]">
                  {col.items.length}
                </span>
              </div>

              <div className="space-y-2">
                {col.items.length === 0 && (
                  <div className="py-3 text-center text-[12px] text-[#8E8E93]">Empty</div>
                )}
                {col.items.map((t) => {
                  const loc = t.location_id ? locById.get(t.location_id) : null;
                  return (
                    <div
                      key={t.id}
                      onClick={() => setDetailTarget({ kind: 'task', item: t })}
                      className="cursor-pointer rounded-xl bg-[#F2F2F7]/80 p-2.5 active:opacity-80"
                    >
                      <div className="text-[13.5px] font-semibold text-[#1C1C1E]">{t.title}</div>
                      <div className="mt-1 flex flex-wrap items-center justify-between gap-1 text-[11px] text-[#8E8E93]">
                        <span className="flex items-center gap-1 truncate">
                          <MapPin className="h-3 w-3 shrink-0" />
                          {loc ? loc.name : 'General'}
                        </span>
                        {t.fee_estimate != null && (
                          <span className="font-bold tabular-nums text-[#1C1C1E]">
                            {formatMoney(t.fee_estimate, t.fee_currency || project.default_currency)}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* View 3: Sketch Whiteboard + Live Auto-Populated List Cards */}
      {view === 'sketch' && (
        <div className="space-y-2.5">
          <div className="rounded-2xl bg-white p-3 shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold text-[#8E8E93]">
                List Items on Board ({filteredTasks.length})
              </span>
              <button
                type="button"
                onClick={() => setShowCardsOnSketch((p) => !p)}
                className="text-[12.5px] font-semibold text-[#007AFF]"
              >
                {showCardsOnSketch ? 'Hide Cards' : 'Show Cards'}
              </button>
            </div>
            {showCardsOnSketch && (
              <div className="mt-2 flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                {filteredTasks.map((t) => {
                  const loc = t.location_id ? locById.get(t.location_id) : null;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setDetailTarget({ kind: 'task', item: t })}
                      className="w-44 shrink-0 rounded-xl bg-[#F2F2F7] p-2.5 text-left"
                    >
                      <div className="truncate text-[12.5px] font-semibold text-[#1C1C1E]">
                        {t.is_completed ? '✓ ' : ''}
                        {t.title}
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-[#8E8E93]">
                        {loc ? loc.name : 'General'}
                        {t.fee_estimate != null
                          ? ` · ${formatMoney(t.fee_estimate, t.fee_currency || project.default_currency)}`
                          : ''}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white p-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
            <div className="flex items-center gap-2">
              {PEN_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    setActiveColor(c);
                    setEraser(false);
                  }}
                  className={`h-7 w-7 rounded-full ${
                    !eraser && activeColor === c ? 'ring-2 ring-[#1C1C1E] ring-offset-2' : ''
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
              <button
                type="button"
                onClick={() => setEraser((p) => !p)}
                className={`flex h-8 w-8 items-center justify-center rounded-full ${
                  eraser ? 'bg-[#1C1C1E] text-white' : 'bg-[#F2F2F7] text-[#3C3C43]'
                }`}
              >
                <Eraser className="h-4 w-4" />
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setStrokes((p) => p.slice(0, -1))}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F2F2F7] text-[#1C1C1E]"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (window.confirm('Clear whiteboard?')) setStrokes([]);
                }}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FF3B30]/10 text-[#FF3B30]"
              >
                <Trash2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleSaveBoard}
                className="flex h-8 items-center gap-1 rounded-full bg-[#007AFF] px-3.5 text-[13px] font-semibold text-white"
              >
                <Save className="h-3.5 w-3.5" />
                <span>Save</span>
              </button>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl bg-white shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
            <canvas
              ref={canvasRef}
              width={720}
              height={500}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={() => setDrawing(false)}
              onPointerCancel={() => setDrawing(false)}
              className="block w-full touch-none bg-white"
            />
          </div>

          <div className="flex items-center justify-between px-1 text-[11.5px] text-[#8E8E93]">
            <span>
              {whiteboard?.updated_at
                ? `Saved by ${whiteboard.updated_by || 'Team'} · ${formatShortDate(whiteboard.updated_at)}`
                : 'Sketch site layouts or flows'}
            </span>
            <span className="font-semibold text-[#248A3D]">{boardMsg}</span>
          </div>
        </div>
      )}

      {/* View 4: Project Notes */}
      {view === 'notes' && (
        <div className="rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[12px] font-semibold uppercase text-[#8E8E93]">
              {project.name} Notes
            </span>
            <span className="text-[12px] font-semibold text-[#248A3D]">{notesMsg}</span>
          </div>
          <textarea
            rows={12}
            value={notes}
            onChange={(e) => {
              setNotes(e.target.value);
              setNotesMsg('');
            }}
            placeholder="Meeting notes, permit requirements, reminders..."
            className="w-full rounded-xl bg-[#F2F2F7]/70 p-3.5 text-[16px] leading-relaxed text-[#1C1C1E] outline-none placeholder:text-[#8E8E93]"
          />
          <button
            type="button"
            onClick={handleSaveNotes}
            className="mt-3 flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-[#007AFF] text-[15px] font-semibold text-white active:opacity-80"
          >
            <Save className="h-4 w-4" />
            <span>Save Notes</span>
          </button>
        </div>
      )}

      {detailTarget && (
        <ItemDetailSheet
          project={project}
          target={detailTarget}
          locations={orderedLocations}
          files={files}
          currentUser={currentUser}
          onClose={() => setDetailTarget(null)}
          onRefresh={onRefresh}
        />
      )}
    </div>
  );
}
