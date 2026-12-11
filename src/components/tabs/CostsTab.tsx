import { useState } from 'react';
import { Calculator as CalcIcon, CheckCircle2, Plus, Trash2 } from 'lucide-react';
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
      <div className="rounded-2xl bg-white p-4 shadow-[0_1px_3px_rgba(0,0,0,0.06)]">
        <div className="flex items-start justify-between">
          <div>
            <div className="text-[12px] font-semibold uppercase tracking-wide text-[#8E8E93]">
              Total ({project.default_currency})
            </div>
            <div className="mt-0.5 text-[28px] font-bold leading-tight tabular-nums text-[#1C1C1E]">
              {formatMoney(grandTotal, project.default_currency)}
            </div>
            <div className="text-[13px] font-medium tabular-nums text-[#8E8E93]">
              ≈ {formatMoney(altTotal, altCurrency)} (₱{rate} / $1)
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="flex h-9 items-center gap-1 rounded-full bg-[#007AFF] px-3.5 text-[13px] font-semibold text-white active:opacity-80"
          >
            <Plus className="h-4 w-4" />
            <span>Add Cost</span>
          </button>
        </div>

        <div className="mt-3.5 grid grid-cols-2 gap-3 border-t border-black/[0.06] pt-3 text-[13px]">
          <div>
            <div className="text-[#8E8E93]">Estimated</div>
            <div className="font-bold tabular-nums text-[#FF9500]">
              {formatMoney(totalEstimated, project.default_currency)}
            </div>
          </div>
          <div>
            <div className="text-[#8E8E93]">Paid</div>
            <div className="font-bold tabular-nums text-[#248A3D]">
              {formatMoney(totalPaid, project.default_currency)}
            </div>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setShowCalc((p) => !p)}
        className="flex h-11 w-full items-center justify-between rounded-2xl bg-white px-4 text-[14px] font-semibold text-[#1C1C1E] shadow-[0_1px_3px_rgba(0,0,0,0.05)]"
      >
        <span className="flex items-center gap-2">
          <CalcIcon className="h-4 w-4 text-[#FF9500]" />
          <span>Calculator</span>
        </span>
        <span className="text-[13px] font-semibold text-[#007AFF]">
          {showCalc ? 'Hide' : 'Show'}
        </span>
      </button>

      {showCalc && (
        <Calculator
          currency={project.default_currency}
          onUseAmount={handleUseCalculatedAmount}
        />
      )}

      <div className="divide-y divide-black/[0.06] overflow-hidden rounded-2xl bg-white shadow-[0_1px_3px_rgba(0,0,0,0.06)]">
        {costs.length === 0 && (
          <div className="p-5 text-center text-[14px] text-[#8E8E93]">
            No costs logged yet.
          </div>
        )}
        {costs.map((c) => (
          <div key={c.id} className="flex items-start justify-between gap-3 p-4">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="truncate text-[15px] font-semibold text-[#1C1C1E]">{c.title}</span>
                <span className="rounded-md bg-[#F2F2F7] px-1.5 py-0.5 text-[11px] font-medium text-[#8E8E93]">
                  {c.category}
                </span>
              </div>
              <div className="mt-0.5 text-[17px] font-bold tabular-nums text-[#1C1C1E]">
                {formatMoney(c.amount, c.currency)}
              </div>
              {c.notes && <p className="mt-0.5 text-[13px] text-[#8E8E93]">{c.notes}</p>}
              {c.status === 'paid' && (
                <div className="mt-1 text-[12px] font-semibold text-[#248A3D]">
                  ✓ Paid by {c.paid_by || 'Team'} · {c.paid_date}
                </div>
              )}
            </div>

            <div className="flex flex-col items-end gap-2">
              <button
                type="button"
                onClick={() => handleTogglePaid(c)}
                className={`inline-flex h-8 items-center gap-1 rounded-full px-3 text-[12px] font-semibold ${
                  c.status === 'paid'
                    ? 'bg-[#34C759]/15 text-[#248A3D]'
                    : 'bg-[#FF9500]/15 text-[#C93400]'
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
                className="p-1 text-[#C7C7CC] hover:text-[#FF3B30]"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-[24px] bg-[#F2F2F7] p-5 sm:rounded-[24px] safe-bottom">
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-black/15 sm:hidden" />
            <div className="mb-4 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="text-[16px] text-[#007AFF]"
              >
                Cancel
              </button>
              <h2 className="text-[17px] font-semibold text-[#1C1C1E]">New Cost</h2>
              <button
                type="button"
                disabled={!title.trim()}
                onClick={handleCreateCost}
                className="text-[16px] font-semibold text-[#007AFF] disabled:opacity-40"
              >
                Save
              </button>
            </div>
            <form onSubmit={handleCreateCost} className="overflow-hidden rounded-2xl bg-white">
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Item (e.g. NWRB Filing Fee)"
                className="h-12 w-full border-b border-black/[0.06] px-4 text-[16px] outline-none"
              />
              <div className="grid grid-cols-3 divide-x divide-black/[0.06] border-b border-black/[0.06]">
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as Currency)}
                  className="h-12 bg-white px-3 text-[16px] outline-none"
                >
                  <option value="PHP">PHP</option>
                  <option value="USD">USD</option>
                </select>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="Amount"
                  className="col-span-2 h-12 px-4 text-[16px] outline-none"
                />
              </div>
              <div className="grid grid-cols-2 divide-x divide-black/[0.06] border-b border-black/[0.06]">
                <input
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="Category"
                  className="h-12 px-4 text-[16px] outline-none"
                />
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as 'estimated' | 'paid')}
                  className="h-12 bg-white px-3 text-[16px] outline-none"
                >
                  <option value="estimated">Estimated</option>
                  <option value="paid">Already Paid</option>
                </select>
              </div>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Notes"
                className="w-full px-4 py-3 text-[16px] outline-none"
              />
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
