import { useState } from 'react';
import { Calculator as CalcIcon, CheckCircle2, Plus, Trash2, X } from 'lucide-react';
import type { Currency, OpsCost, OpsProject, OpsTeamMember } from '../../lib/types';
import { formatMoney, supabase } from '../../lib/supabase';
import Calculator from '../Calculator';

interface CostsTabProps {
  project: OpsProject;
  costs: OpsCost[];
  currentUser: OpsTeamMember;
  onRefresh: () => Promise<void>;
}

export default function CostsTab({ project, costs, currentUser, onRefresh }: CostsTabProps) {
  const [showCalc, setShowCalc] = useState(true);
  const [showAdd, setShowAdd] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Permits');
  const [currency, setCurrency] = useState<Currency>(project.default_currency);
  const [amount, setAmount] = useState('');
  const [status, setStatus] = useState<'estimated' | 'paid'>('estimated');
  const [notes, setNotes] = useState('');

  const rate = Number(project.exchange_rate_php || 58);

  const toProjectCurrency = (c: OpsCost) => {
    const val = Number(c.amount || 0);
    if (c.currency === project.default_currency) return val;
    if (project.default_currency === 'PHP' && c.currency === 'USD') return val * rate;
    if (project.default_currency === 'USD' && c.currency === 'PHP') return val / rate;
    return val;
  };

  const totalEstimated = costs
    .filter((c) => c.status === 'estimated')
    .reduce((s, c) => s + toProjectCurrency(c), 0);
  const totalPaid = costs
    .filter((c) => c.status === 'paid')
    .reduce((s, c) => s + toProjectCurrency(c), 0);
  const grandTotal = totalEstimated + totalPaid;

  const altCurrency: Currency = project.default_currency === 'PHP' ? 'USD' : 'PHP';
  const altTotal =
    project.default_currency === 'PHP' ? grandTotal / rate : grandTotal * rate;

  const handleUseCalculatedAmount = (val: number) => {
    setAmount(String(val));
    setCurrency(project.default_currency);
    setShowAdd(true);
  };

  const handleCreateCost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await supabase.from('costs').insert({
      project_id: project.id,
      title: title.trim(),
      category: category.trim() || 'General',
      currency,
      amount: Number(amount) || 0,
      status,
      paid_by: status === 'paid' ? currentUser.display_name : null,
      paid_date: status === 'paid' ? new Date().toISOString().slice(0, 10) : null,
      notes: notes.trim(),
    });
    setTitle('');
    setAmount('');
    setNotes('');
    setShowAdd(false);
    await onRefresh();
  };

  const handleTogglePaid = async (c: OpsCost) => {
    const nextStatus = c.status === 'paid' ? 'estimated' : 'paid';
    await supabase
      .from('costs')
      .update({
        status: nextStatus,
        paid_by: nextStatus === 'paid' ? currentUser.display_name : null,
        paid_date: nextStatus === 'paid' ? new Date().toISOString().slice(0, 10) : null,
      })
      .eq('id', c.id);
    await onRefresh();
  };

  return (
    <div className="space-y-3">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-start justify-between">
          <div>
            <div className="text-xs font-semibold text-slate-500">
              Combined Total ({project.default_currency})
            </div>
            <div className="mt-0.5 text-2xl font-bold text-slate-900">
              {formatMoney(grandTotal, project.default_currency)}
            </div>
            <div className="text-xs font-medium text-slate-500">
              ≈ {formatMoney(altTotal, altCurrency)} (at ₱{rate} / $1)
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="flex h-9 items-center gap-1 rounded-full px-3.5 text-xs font-semibold text-white"
            style={{ backgroundColor: project.accent_color }}
          >
            <Plus className="h-4 w-4" />
            <span>Add Cost</span>
          </button>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 text-xs">
          <div>
            <span className="text-slate-500">Estimated</span>
            <div className="font-bold text-amber-700">
              {formatMoney(totalEstimated, project.default_currency)}
            </div>
          </div>
          <div>
            <span className="text-slate-500">Paid</span>
            <div className="font-bold text-emerald-700">
              {formatMoney(totalPaid, project.default_currency)}
            </div>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setShowCalc((p) => !p)}
        className="flex h-10 w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700"
      >
        <span className="flex items-center gap-2">
          <CalcIcon className="h-4 w-4 text-teal-700" />
          <span>Built-In Cost Calculator</span>
        </span>
        <span className="text-slate-400">{showCalc ? 'Hide' : 'Show'}</span>
      </button>

      {showCalc && (
        <Calculator
          currency={project.default_currency}
          onUseAmount={handleUseCalculatedAmount}
        />
      )}

      <div className="space-y-2.5">
        {costs.map((c) => (
          <div
            key={c.id}
            className="flex items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="truncate text-sm font-bold text-slate-900">{c.title}</span>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                  {c.category}
                </span>
              </div>
              <div className="mt-1 text-base font-bold text-slate-900">
                {formatMoney(c.amount, c.currency)}
              </div>
              {c.notes && <p className="mt-0.5 text-xs text-slate-500">{c.notes}</p>}
              {c.status === 'paid' && (
                <div className="mt-1 text-[11px] font-semibold text-emerald-700">
                  ✓ Paid by {c.paid_by || 'Team'} · {c.paid_date}
                </div>
              )}
            </div>

            <div className="flex flex-col items-end gap-2">
              <button
                type="button"
                onClick={() => handleTogglePaid(c)}
                className={`inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold ${
                  c.status === 'paid'
                    ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
                    : 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{c.status === 'paid' ? 'Paid' : 'Mark Paid'}</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!window.confirm('Delete this cost item?')) return;
                  await supabase.from('costs').delete().eq('id', c.id);
                  await onRefresh();
                }}
                className="p-1 text-slate-400 hover:text-red-600"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/40 sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl bg-white p-5 sm:rounded-2xl safe-bottom">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold">Add Cost Item</h2>
              <button type="button" onClick={() => setShowAdd(false)}>
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleCreateCost} className="space-y-3">
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Item (e.g. NWRB Filing Fee)"
                className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm"
              />
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as Currency)}
                  className="h-11 rounded-xl border border-slate-200 bg-white px-2 text-sm"
                >
                  <option value="PHP">PHP (₱)</option>
                  <option value="USD">USD ($)</option>
                </select>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="Amount"
                  className="col-span-2 h-11 rounded-xl border border-slate-200 px-3 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="Category"
                  className="h-11 rounded-xl border border-slate-200 px-3 text-sm"
                />
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as 'estimated' | 'paid')}
                  className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm"
                >
                  <option value="estimated">Estimated</option>
                  <option value="paid">Already Paid</option>
                </select>
              </div>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Notes..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="h-11 w-full rounded-xl bg-slate-900 text-sm font-semibold text-white"
              >
                Save Cost
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
