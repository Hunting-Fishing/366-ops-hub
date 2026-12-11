import { useEffect, useRef, useState } from 'react';
import { Eraser, RotateCcw, Save, Trash2 } from 'lucide-react';
import type {
  OpsProject,
  OpsTeamMember,
  OpsWhiteboard,
  WhiteboardStroke,
} from '../../lib/types';
import { formatShortDate, supabase } from '../../lib/supabase';

interface BoardTabProps {
  project: OpsProject;
  whiteboard: OpsWhiteboard | null;
  currentUser: OpsTeamMember;
  onRefresh: () => Promise<void>;
}

const PEN_COLORS = ['#0F172A', '#2563EB', '#DC2626', '#059669'];

export default function BoardTab({
  project,
  whiteboard,
  currentUser,
  onRefresh,
}: BoardTabProps) {
  const [segment, setSegment] = useState<'notes' | 'whiteboard'>('notes');
  const [notes, setNotes] = useState(project.notes || '');
  const [notesMsg, setNotesMsg] = useState('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [strokes, setStrokes] = useState<WhiteboardStroke[]>(whiteboard?.strokes || []);
  const [drawing, setDrawing] = useState(false);
  const [activeColor, setActiveColor] = useState('#0F172A');
  const [eraser, setEraser] = useState(false);
  const [boardMsg, setBoardMsg] = useState('');

  useEffect(() => {
    setNotes(project.notes || '');
  }, [project.id, project.notes]);

  useEffect(() => {
    setStrokes(whiteboard?.strokes || []);
  }, [project.id, whiteboard]);

  useEffect(() => {
    if (segment !== 'whiteboard') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);

    // Subtle dot grid
    ctx.fillStyle = '#E2E8F0';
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
  }, [segment, strokes]);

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
    await supabase
      .from('projects')
      .update({ notes, updated_at: new Date().toISOString() })
      .eq('id', project.id);
    setNotesMsg('Notes saved');
    await onRefresh();
  };

  const handleSaveBoard = async () => {
    await supabase.from('whiteboards').upsert({
      project_id: project.id,
      strokes,
      updated_by: currentUser.display_name,
      updated_at: new Date().toISOString(),
    });
    setBoardMsg('Whiteboard saved');
    await onRefresh();
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-200/70 p-1 text-xs font-semibold">
        <button
          type="button"
          onClick={() => setSegment('notes')}
          className={`h-9 rounded-xl transition ${
            segment === 'notes' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          Project Notes
        </button>
        <button
          type="button"
          onClick={() => setSegment('whiteboard')}
          className={`h-9 rounded-xl transition ${
            segment === 'whiteboard' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          Whiteboard
        </button>
      </div>

      {segment === 'notes' ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <label className="mb-2 block text-xs font-bold text-slate-700">
            Running Notes for {project.name}
          </label>
          <textarea
            rows={12}
            value={notes}
            onChange={(e) => {
              setNotes(e.target.value);
              setNotesMsg('');
            }}
            placeholder="Meeting notes, permit requirements, next steps, reminders..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm leading-relaxed outline-none focus:border-teal-600 focus:bg-white"
          />
          <div className="mt-3 flex items-center justify-between">
            <span className="text-xs font-medium text-teal-700">{notesMsg}</span>
            <button
              type="button"
              onClick={handleSaveNotes}
              className="flex h-10 items-center gap-1.5 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white"
            >
              <Save className="h-4 w-4" />
              <span>Save Notes</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-2.5 shadow-sm">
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
                    !eraser && activeColor === c ? 'ring-2 ring-slate-900 ring-offset-2' : ''
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
              <button
                type="button"
                onClick={() => setEraser((p) => !p)}
                className={`flex h-8 w-8 items-center justify-center rounded-lg border ${
                  eraser ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 text-slate-600'
                }`}
                title="Eraser"
              >
                <Eraser className="h-4 w-4" />
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setStrokes((p) => p.slice(0, -1))}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-700"
                title="Undo"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (window.confirm('Clear whiteboard?')) setStrokes([]);
                }}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-red-600"
                title="Clear"
              >
                <Trash2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleSaveBoard}
                className="flex h-8 items-center gap-1 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white"
              >
                <Save className="h-3.5 w-3.5" />
                <span>Save</span>
              </button>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <canvas
              ref={canvasRef}
              width={720}
              height={540}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={() => setDrawing(false)}
              onPointerCancel={() => setDrawing(false)}
              className="block w-full touch-none bg-white"
            />
          </div>

          <div className="flex items-center justify-between px-1 text-[11px] text-slate-500">
            <span>
              {whiteboard?.updated_at
                ? `Last saved by ${whiteboard.updated_by || 'Team'} · ${formatShortDate(whiteboard.updated_at)}`
                : 'Sketch site layouts, well depths, or app flows'}
            </span>
            <span className="font-semibold text-teal-700">{boardMsg}</span>
          </div>
        </div>
      )}
    </div>
  );
}
