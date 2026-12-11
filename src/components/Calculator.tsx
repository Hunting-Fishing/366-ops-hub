import { useState } from 'react';
import { Delete } from 'lucide-react';

interface CalculatorProps {
  currency: 'PHP' | 'USD';
  onUseAmount: (amount: number) => void;
}

/**
 * Safe arithmetic parser (supports +, -, *, /, %, decimals) without eval().
 */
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

  // Convert percentage like `200+10%` or `50%`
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

export default function Calculator({ currency, onUseAmount }: CalculatorProps) {
  const [expr, setExpr] = useState('');
  const [error, setError] = useState(false);

  const liveValue = evaluateExpression(expr);
  const symbol = currency === 'PHP' ? '₱' : '$';

  const append = (val: string) => {
    setError(false);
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

  const keys = [
    { label: 'C', action: () => { setExpr(''); setError(false); }, kind: 'muted' },
    { label: '⌫', action: () => { setExpr((p) => p.slice(0, -1)); setError(false); }, kind: 'muted', icon: true },
    { label: '%', action: () => append('%'), kind: 'muted' },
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
    { label: '=', action: handleEquals, kind: 'eq' },
  ];

  const displayExpr = expr.replace(/\*/g, '×').replace(/\//g, '÷') || '0';

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
      <div className="mb-3 rounded-xl bg-slate-900 px-3.5 py-2.5 text-right text-white">
        <div className="truncate font-mono text-lg tracking-wide">{displayExpr}</div>
        <div className="mt-0.5 text-xs text-slate-300">
          {error
            ? 'Check math expression'
            : liveValue !== null
              ? `= ${symbol}${liveValue.toLocaleString('en-US')}`
              : `${currency} Calculator`}
        </div>
      </div>

      <div className="grid grid-cols-4 gap-2">
        {keys.map((k) => {
          const base =
            'flex h-12 items-center justify-center rounded-xl text-base font-semibold active:scale-95 transition';
          const style =
            k.kind === 'eq'
              ? 'bg-teal-700 text-white hover:bg-teal-800'
              : k.kind === 'op'
                ? 'bg-slate-800 text-white hover:bg-slate-900'
                : k.kind === 'muted'
                  ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  : 'bg-slate-50 text-slate-900 border border-slate-200 hover:bg-slate-100';
          return (
            <button
              key={k.label}
              type="button"
              onClick={k.action}
              className={`${base} ${style} ${k.span ? 'col-span-2' : ''}`}
            >
              {k.icon ? <Delete className="h-4 w-4" /> : k.label}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        disabled={liveValue === null || liveValue < 0}
        onClick={() => liveValue !== null && onUseAmount(liveValue)}
        className="mt-3 w-full rounded-xl bg-teal-50 py-2.5 text-sm font-semibold text-teal-800 ring-1 ring-teal-200 disabled:opacity-40"
      >
        {liveValue !== null
          ? `Use ${symbol}${liveValue.toLocaleString('en-US')} in New Cost`
          : 'Calculate an amount to log'}
      </button>
    </div>
  );
}
