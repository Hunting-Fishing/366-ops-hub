import { useState } from 'react';
import { Check, Delete, Link2 } from 'lucide-react';
import type {
  Currency,
  OpsProject,
  OpsTask,
  OpsTaskSection,
  OpsTaskStep,
} from '../lib/types';
import { callOpsApi } from '../lib/opsApi';

interface CalculatorProps {
  project: OpsProject;
  allProjects: OpsProject[];
  tasks: OpsTask[];
  sections: OpsTaskSection[];
  steps: OpsTaskStep[];
  onQuickAddCost?: (amount: number) => void;
  onRefresh: () => Promise<void>;
}

function evaluateExpression(raw: string): number | null {
  const cleaned = raw.replace(/\s+/g, '');
  if (!cleaned) return null;
  if (!/^[0-9+\-*/.%()]+$/.test(cleaned)) return null;

  const tokens: string[] = [];
  let i = 0;
  while (i < cleaned.length) {
    const ch = cleaned[i];
    if (/[0-9.]/.test(ch)) {
      let num = ch;
      i++;
      while (i < cleaned.length && /[0-9.]/.test(cleaned[i])) {
        num += cleaned[i++];
      }
      if ((num.match(/\./g) || []).length > 1) return null;
      tokens.push(num);
    } else if (ch === '-' && (tokens.length === 0 || '+-*/('.includes(tokens[tokens.length - 1]))) {
      let num = '-';
      i++;
      while (i < cleaned.length && /[0-9.]/.test(cleaned[i])) {
        num += cleaned[i++];
      }
      if (num === '-') return null;
      tokens.push(num);
    } else if ('+-*/%()'.includes(ch)) {
      tokens.push(ch);
      i++;
    } else {
      return null;
    }
  }

  const expanded: string[] = [];
  for (let idx = 0; idx < tokens.length; idx++) {
    if (tokens[idx] === '%') {
      const prev = Number(expanded.pop());
      if (Number.isNaN(prev)) return null;
      expanded.push(String(prev / 100));
    } else {
      expanded.push(tokens[idx]);
    }
  }

  let pos = 0;
  const parseExpr = (): number | null => {
    let left = parseTerm();
    if (left === null) return null;
    while (pos < expanded.length && (expanded[pos] === '+' || expanded[pos] === '-')) {
      const op = expanded[pos++];
      const right = parseTerm();
      if (right === null) return null;
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  const parseTerm = (): number | null => {
    let left = parseFactor();
    if (left === null) return null;
    while (pos < expanded.length && (expanded[pos] === '*' || expanded[pos] === '/')) {
      const op = expanded[pos++];
      const right = parseFactor();
      if (right === null) return null;
      if (op === '/' && right === 0) return null;
      left = op === '*' ? left * right : left / right;
    }
    return left;
  };

  const parseFactor = (): number | null => {
    if (pos >= expanded.length) return null;
    if (expanded[pos] === '(') {
      pos++;
      const inner = parseExpr();
      if (inner === null || expanded[pos] !== ')') return null;
      pos++;
      return inner;
    }
    const val = Number(expanded[pos++]);
    return Number.isFinite(val) ? val : null;
  };

  const result = parseExpr();
  if (result === null || pos !== expanded.length || !Number.isFinite(result)) return null;
  return Math.round(result * 100) / 100;
}

export default function Calculator({
  project,
  allProjects,
  tasks,
  sections,
  steps,
  onQuickAddCost,
  onRefresh,
}: CalculatorProps) {
  const [expr, setExpr] = useState('');
  const [error, setError] = useState(false);

  const [linkMode, setLinkMode] = useState<'line' | 'page'>('line');
  const [calcCurrency, setCalcCurrency] = useState<Currency>(project.default_currency);
  const [selectedLineKey, setSelectedLineKey] = useState<string>(() =>
    tasks[0] ? `task:${tasks[0].id}` : ''
  );
  const [selectedPageId, setSelectedPageId] = useState<string>(project.id);
  const [costLabel, setCostLabel] = useState('');
  const [linking, setLinking] = useState(false);
  const [linkedMsg, setLinkedMsg] = useState<string | null>(null);

  const liveValue = evaluateExpression(expr);
  const symbol = calcCurrency === 'PHP' ? '₱' : '$';

  const append = (val: string) => {
    setError(false);
    setLinkedMsg(null);
    setExpr((prev) => prev + val);
  };

  const handleEquals = () => {
    const val = evaluateExpression(expr);
    if (val === null) {
      setError(true);
      return;
    }
    setExpr(String(val));
  };

  const handleLinkToTarget = async () => {
    if (liveValue === null || liveValue < 0 || linking) return;
    setLinking(true);
    setLinkedMsg(null);

    try {
      if (linkMode === 'line') {
        if (!selectedLineKey) {
          onQuickAddCost?.(liveValue);
          setLinking(false);
          return;
        }
        const [kind, id] = selectedLineKey.split(':');
        if (kind === 'task') {
          await callOpsApi('update_task', {
            id,
            fee_estimate: liveValue,
            fee_currency: calcCurrency,
          });
        } else if (kind === 'step') {
          await callOpsApi('update_step', {
            id,
            quote_price: liveValue,
            quote_currency: calcCurrency,
          });
        }
        await onRefresh();
        setLinkedMsg(`Linked ${symbol}${liveValue.toLocaleString('en-US')} to line`);
      } else {
        const targetProj = allProjects.find((p) => p.id === selectedPageId) || project;
        await callOpsApi('create_cost', {
          project_id: targetProj.id,
          title: costLabel.trim() || 'Calculated Estimate',
          category: 'Calculator',
          currency: calcCurrency,
          amount: liveValue,
          status: 'estimated',
          notes: `Linked from Calculator`,
        });
        setCostLabel('');
        await onRefresh();
        setLinkedMsg(`Saved to ${targetProj.name}`);
      }
    } finally {
      setLinking(false);
    }
  };

  const keys = [
    { label: 'C', action: () => { setExpr(''); setError(false); setLinkedMsg(null); }, kind: 'top' },
    { label: '⌫', action: () => { setExpr((p) => p.slice(0, -1)); setError(false); }, kind: 'top', icon: true },
    { label: '%', action: () => append('%'), kind: 'top' },
    { label: '÷', action: () => append('/'), kind: 'op' },
    { label: '7', action: () => append('7'), kind: 'num' },
    { label: '8', action: () => append('8'), kind: 'num' },
    { label: '9', action: () => append('9'), kind: 'num' },
    { label: '×', action: () => append('*'), kind: 'op' },
    { label: '4', action: () => append('4'), kind: 'num' },
    { label: '5', action: () => append('5'), kind: 'num' },
    { label: '6', action: () => append('6'), kind: 'num' },
    { label: '−', action: () => append('-'), kind: 'op' },
    { label: '1', action: () => append('1'), kind: 'num' },
    { label: '2', action: () => append('2'), kind: 'num' },
    { label: '3', action: () => append('3'), kind: 'num' },
    { label: '+', action: () => append('+'), kind: 'op' },
    { label: '0', action: () => append('0'), kind: 'num', span: true },
    { label: '.', action: () => append('.'), kind: 'num' },
    { label: '=', action: handleEquals, kind: 'op' },
  ];

  const displayExpr = expr.replace(/\*/g, '×').replace(/\//g, '÷') || '0';

  return (
    <div className="space-y-2.5">
      <div className="rounded-2xl bg-[#1C1C1E] p-3.5 shadow-[0_2px_8px_rgba(0,0,0,0.12)]">
        <div className="mb-2.5 flex items-end justify-between gap-2 px-1">
          <select
            value={calcCurrency}
            onChange={(e) => setCalcCurrency(e.target.value as Currency)}
            className="h-8 rounded-lg bg-[#333336] px-2.5 text-[13px] font-semibold text-white outline-none"
          >
            <option value="PHP">PHP (₱)</option>
            <option value="USD">USD ($)</option>
          </select>
          <div className="min-w-0 text-right">
            <div className="truncate text-[26px] font-light tracking-tight tabular-nums text-white">
              {displayExpr}
            </div>
            <div className="text-[12.5px] font-medium tabular-nums text-[#8E8E93]">
              {error
                ? 'Invalid expression'
                : liveValue !== null
                  ? `= ${symbol}${liveValue.toLocaleString('en-US')}`
                  : `${calcCurrency} Calculator`}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-2">
          {keys.map((k) => {
            const base =
              'flex h-11 items-center justify-center rounded-full text-[18px] font-medium active:opacity-75 transition';
            const style =
              k.kind === 'op'
                ? 'bg-[#FF9500] text-white'
                : k.kind === 'top'
                  ? 'bg-[#D4D4D2] text-[#1C1C1E]'
                  : 'bg-[#333336] text-white';
            return (
              <button
                key={k.label}
                type="button"
                onClick={k.action}
                className={`${base} ${style} ${k.span ? 'col-span-2 justify-start pl-5' : ''}`}
              >
                {k.icon ? <Delete className="h-4 w-4" /> : k.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Link Result To Line or Project Page */}
      <div className="space-y-2.5 rounded-2xl bg-white p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wide text-[#8E8E93]">
            <Link2 className="h-3.5 w-3.5 text-[#007AFF]" />
            <span>Link Calculation To</span>
          </div>
          <div className="grid grid-cols-2 gap-0.5 rounded-lg bg-[#767680]/15 p-0.5 text-[12px] font-semibold">
            <button
              type="button"
              onClick={() => setLinkMode('line')}
              className={`rounded-md px-2.5 py-1 ${
                linkMode === 'line' ? 'bg-white text-[#1C1C1E] shadow-sm' : 'text-[#8E8E93]'
              }`}
            >
              Roadmap Line
            </button>
            <button
              type="button"
              onClick={() => setLinkMode('page')}
              className={`rounded-md px-2.5 py-1 ${
                linkMode === 'page' ? 'bg-white text-[#1C1C1E] shadow-sm' : 'text-[#8E8E93]'
              }`}
            >
              Project Page
            </button>
          </div>
        </div>

        {linkMode === 'line' ? (
          <select
            value={selectedLineKey}
            onChange={(e) => setSelectedLineKey(e.target.value)}
            className="h-11 w-full rounded-xl bg-[#F2F2F7] px-3 text-[15px] font-medium text-[#1C1C1E] outline-none"
          >
            {tasks.length === 0 && <option value="">No lines yet — add as new cost</option>}
            {tasks.map((t) => {
              const tSecs = sections
                .filter((s) => s.task_id === t.id)
                .sort((a, b) => a.sort_order - b.sort_order);
              return (
                <optgroup key={t.id} label={t.title}>
                  <option value={`task:${t.id}`}>★ {t.title} (Main Line)</option>
                  {tSecs.flatMap((sec) =>
                    steps
                      .filter((st) => st.section_id === sec.id)
                      .sort((a, b) => a.sort_order - b.sort_order)
                      .map((st) => (
                        <option key={st.id} value={`step:${st.id}`}>
                          ↳ {sec.title}: {st.title}
                        </option>
                      ))
                  )}
                </optgroup>
              );
            })}
          </select>
        ) : (
          <div className="space-y-2">
            <select
              value={selectedPageId}
              onChange={(e) => setSelectedPageId(e.target.value)}
              className="h-11 w-full rounded-xl bg-[#F2F2F7] px-3 text-[15px] font-medium text-[#1C1C1E] outline-none"
            >
              {allProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.default_currency})
                </option>
              ))}
            </select>
            <input
              value={costLabel}
              onChange={(e) => setCostLabel(e.target.value)}
              placeholder="Cost item label (e.g. Rig Mobilization)"
              className="h-11 w-full rounded-xl bg-[#F2F2F7] px-3 text-[16px] outline-none placeholder:text-[#8E8E93]"
            />
          </div>
        )}

        <button
          type="button"
          disabled={liveValue === null || liveValue < 0 || linking}
          onClick={handleLinkToTarget}
          className="flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-[#007AFF] text-[15px] font-semibold text-white active:opacity-80 disabled:opacity-40"
        >
          {linkedMsg ? (
            <>
              <Check className="h-4 w-4" />
              <span>{linkedMsg}</span>
            </>
          ) : liveValue !== null ? (
            <span>
              {linking
                ? 'Linking...'
                : linkMode === 'line'
                  ? `Apply ${symbol}${liveValue.toLocaleString('en-US')} to Selected Line`
                  : `Save ${symbol}${liveValue.toLocaleString('en-US')} to Project`}
            </span>
          ) : (
            <span>Calculate an amount to link</span>
          )}
        </button>
      </div>
    </div>
  );
}
