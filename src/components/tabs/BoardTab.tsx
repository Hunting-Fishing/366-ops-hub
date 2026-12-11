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

const PEN_COLORS = ['#1C1C1E', '#007AFF', '#FF3B30', '#34C759'];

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
    if (segment !== 'whiteboard') return;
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
    setNotesMsg('Saved');
    await onRefresh();
  };

  const handleSaveBoard = async () => {
    await supabase.from('whiteboards').upsert({
      project_id: project.id,
      strokes,
      updated_by: currentUser.display_name,
      updated_at: new Date().toISOString(),
    });
    setBoardMsg('Saved');
    await onRefresh();
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-0.5 rounded-[10px] bg-[#767680]/15 p-0.5 text-[13px] font-semibold">
        <button
          type="button"
          onClick={() => setSegment('notes')}
          className={`h-8 rounded-[8px] transition ${
            segment === 'notes' ? 'bg-white text-[#1C1C1E] shadow-sm' : 'text-[#3C3C43]/70'
          }`}
        >
          Notes
        </button>
        <button
          type="button"
          onClick={() => setSegment('whiteboard')}
          className={`h-8 rounded-[8px] transition ${
            segment === 'whiteboard' ? 'bg-white text-[#1C1C1E] shadow-sm' : 'text-[#3C3C43]/70'
          }`}
        >
          Whiteboard
        </button>
      </div>

      {segment === 'notes' ? (
        <div className="rounded-2xl bg-white p-4 shadow-[0_1px_3px_rgba(0,0,0,0.06)]">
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
      ) : (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white p-3 shadow-[0_1px_3px_rgba(0,0,0,0.06)]">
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
                title="Eraser"
              >
                <Eraser className="h-4 w-4" />
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setStrokes((p) => p.slice(0, -1))}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F2F2F7] text-[#1C1C1E]"
                title="Undo"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (window.confirm('Clear whiteboard?')) setStrokes([]);
                }}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FF3B30]/10 text-[#FF3B30]"
                title="Clear"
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

          <div className="overflow-hidden rounded-2xl bg-white shadow-[0_1px_3px_rgba(0,0,0,0.06)]">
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

          <div className="flex items-center justify-between px-1 text-[12px] text-[#8E8E93]">
            <span>
              {whiteboard?.updated_at
                ? `Saved by ${whiteboard.updated_by || 'Team'} · ${formatShortDate(whiteboard.updated_at)}`
                : 'Draw site layouts, well depths, or app flows'}
            </span>
            <span className="font-semibold text-[#248A3D]">{boardMsg}</span>
          </div>
        </div>
      )}
    </div>
  );
}
